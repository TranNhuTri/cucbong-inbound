import { imagePlanResponseSchema, updateOrderInputsRequestSchema } from "@cucbong/core";
import { Hono } from "hono";
import { buildOrderWorkbook } from "../excel/workbook-builder";
import { buildImagePlan } from "../images/image-plan";
import { parseDescriptionImages } from "../parsers/1688/description-images";
import { buildOrderUrl, buildProductUrl } from "../parsers/1688/links";
import { getSeoViews } from "../services/seo-service";
import { getSettings } from "../services/settings-service";
import { getOrderDetail } from "../services/order-service";
import type { AppContext } from "../app";
import { authenticate, requireManager, type AuthEnv } from "../middleware/auth";
import { apiError } from "../middleware/errors";

// All people of the shop see the same orders. The extension also reads the image plan, with its token.
export function orderRoutes({ repo, seo, accounts, now }: AppContext) {
  const session = authenticate({ accounts, now }, ["session"]);
  const sessionOrToken = authenticate({ accounts, now }, ["session", "token"]);

  // The order as the web shows it: with the SEO content that products already have.
  async function detailWithSeo(orderId: string) {
    const detail = await getOrderDetail(repo, orderId);
    return detail && { ...detail, seo: await getSeoViews(repo, seo, detail.products.map((product) => product.productId)) };
  }

  async function planForOrder(orderId: string, productId?: string) {
    const detail = await getOrderDetail(repo, orderId);
    if (!detail) return "no_order";
    const descriptions = new Map<string, string[]>();
    for (const { productId: id } of detail.products) descriptions.set(id, parseDescriptionImages(await repo.getRawPayload("snapshot", id)));
    return buildImagePlan(detail.order, detail.products, descriptions, productId);
  }

  return new Hono<AuthEnv>()
    .get("/orders", session, async (c) => {
      const [orders, images] = await Promise.all([repo.listOrders(), repo.getFirstImageUrls()]);
      return c.json({ orders: orders.map((order) => ({ ...order, firstImageUrl: images[order.orderId] ?? null, orderUrl: buildOrderUrl(order.orderId) })) });
    })
    .get("/orders/:id", session, async (c) => {
      const detail = await detailWithSeo(c.req.param("id"));
      return detail ? c.json(detail) : apiError(c, 404, "not_found", "Không tìm thấy đơn hàng");
    })
    .get("/orders/:id/export", session, async (c) => {
      const detail = await detailWithSeo(c.req.param("id"));
      if (!detail) return apiError(c, 404, "not_found", "Không tìm thấy đơn hàng");
      const settings = await getSettings(repo);
      const summary = {
        trackingNumbers: detail.trackingNumbers,
        priceSummary: detail.priceSummary,
        exchangeRate: detail.inputs.exchangeRate ?? settings.exchangeRate,
        profitMargin: settings.profitMargin,
        ...(settings.shopInfoBlock ? { shopInfoBlock: settings.shopInfoBlock } : {}),
        productUrl: buildProductUrl,
      };
      const file = await buildOrderWorkbook(detail, summary);
      const day = new Date().toISOString().slice(0, 10).replaceAll("-", "");
      return new Response(new Uint8Array(file), {
        headers: {
          "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "content-disposition": `attachment; filename="1688_${detail.order.orderId}_${day}.xlsx"`,
        },
      });
    })
    // The extension asks what to download for one product (?product=) or for the whole order.
    .get("/orders/:id/image-plan", sessionOrToken, async (c) => {
      const plan = await planForOrder(c.req.param("id"), c.req.query("product"));
      if (plan === "no_order") return apiError(c, 404, "not_found", "Không tìm thấy đơn hàng");
      return plan ? c.json(imagePlanResponseSchema.parse(plan)) : apiError(c, 404, "not_found", "Không tìm thấy sản phẩm");
    })
    // A snapshot page knows only its entry id: find the order, then plan one product or the whole order.
    .get("/image-plan", sessionOrToken, async (c) => {
      const entryId = c.req.query("entryId");
      const scope = c.req.query("scope");
      if (!entryId || (scope !== "product" && scope !== "order")) return apiError(c, 400, "validation", "Cần entryId và scope (product hoặc order)");
      const owner = await repo.findLineOwner(entryId);
      if (!owner) return apiError(c, 404, "not_found", "Không tìm thấy sản phẩm của trang này. Hãy lấy đơn trước.");
      const plan = await planForOrder(owner.orderId, scope === "product" ? owner.productId : undefined);
      return plan && plan !== "no_order" ? c.json(imagePlanResponseSchema.parse(plan)) : apiError(c, 404, "not_found", "Không tìm thấy sản phẩm");
    })
    .delete("/orders/:id", session, requireManager, async (c) => {
      if (!(await repo.deleteOrder(c.req.param("id")))) return apiError(c, 404, "not_found", "Không tìm thấy đơn hàng");
      return c.json({ ok: true });
    })
    .patch("/orders/:id", session, async (c) => {
      const body = updateOrderInputsRequestSchema.safeParse(await c.req.json().catch(() => null));
      if (!body.success) return apiError(c, 400, "validation", "Dữ liệu không hợp lệ (cần có expectedVersion)");
      const orderId = c.req.param("id");
      const { expectedVersion, ...inputs } = body.data;
      const result = await repo.updateOrderInputs(orderId, inputs, { expectedVersion, actorId: c.get("user").id, now: now() });
      if (result.status === "not_found") return apiError(c, 404, "not_found", "Không tìm thấy đơn hàng");
      if (result.status === "version_conflict") return apiError(c, 409, "version_conflict", "Đơn hàng vừa được người khác sửa, hãy tải lại trang");
      return c.json(await detailWithSeo(orderId));
    });
}

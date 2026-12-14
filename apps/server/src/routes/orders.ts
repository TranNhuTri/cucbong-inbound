import { updateOrderInputsRequestSchema } from "@cucbong/core";
import { Hono } from "hono";
import { buildOrderWorkbook } from "../excel/workbook-builder";
import { downloadFolders, planImageFolders } from "../images/product-images";
import { createZip } from "../images/zip";
import { parseDescriptionImages } from "../parsers/1688/description-images";
import { buildOrderUrl, buildProductUrl } from "../parsers/1688/links";
import { getAiKey, getSettings } from "../services/settings-service";
import { TranslateError, translateOrder } from "../services/translate-service";
import { getOrderDetail } from "../services/order-service";
import type { AppDeps } from "../app";

export function orderRoutes({ repo, createTranslator, fetchImage }: AppDeps) {
  return new Hono()
    .get("/orders", async (c) => {
      const [orders, images] = await Promise.all([repo.listOrders(), repo.getFirstImageUrls()]);
      return c.json({ orders: orders.map((order) => ({ ...order, firstImageUrl: images[order.orderId] ?? null, orderUrl: buildOrderUrl(order.orderId) })) });
    })
    .get("/orders/:id", async (c) => {
      const detail = await getOrderDetail(repo, c.req.param("id"));
      return detail ? c.json(detail) : c.json({ error: "Order not found" }, 404);
    })
    .post("/orders/:id/translate", async (c) => {
      const aiKey = await getAiKey(repo);
      if (!aiKey) return c.json({ error: "Chưa nhập khóa AI trong Cài đặt" }, 400);
      const orderId = c.req.param("id");
      try {
        if (!(await translateOrder(repo, createTranslator(aiKey), orderId))) return c.json({ error: "Order not found" }, 404);
      } catch (error) {
        if (error instanceof TranslateError) return c.json({ error: error.message }, 502);
        throw error;
      }
      return c.json(await getOrderDetail(repo, orderId));
    })
    .get("/orders/:id/export", async (c) => {
      const detail = await getOrderDetail(repo, c.req.param("id"));
      if (!detail) return c.json({ error: "Order not found" }, 404);
      const settings = await getSettings(repo);
      const summary = {
        trackingNumbers: detail.trackingNumbers,
        priceSummary: detail.priceSummary,
        exchangeRate: detail.inputs.exchangeRate ?? settings.exchangeRate,
        profitMargin: settings.profitMargin,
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
    // Product photos as a zip: one folder per product (1, 2, 3...), or just one product with ?product=<id>.
    .get("/orders/:id/images.zip", async (c) => {
      const detail = await getOrderDetail(repo, c.req.param("id"));
      if (!detail) return c.json({ error: "Order not found" }, 404);
      const productId = c.req.query("product");
      const descriptions = new Map<string, string[]>();
      for (const { productId: id } of detail.products) descriptions.set(id, parseDescriptionImages(await repo.getRawPayload("snapshot", id)));
      const folders = planImageFolders(detail.order, detail.products, descriptions).filter((folder) => productId === undefined || folder.productId === productId);
      if (folders.length === 0) return c.json({ error: "Product not found" }, 404);
      const files = await downloadFolders(folders, fetchImage);
      if (files.length === 0) return c.json({ error: "Could not download any image" }, 502);
      const name = productId === undefined ? `1688_${detail.order.orderId}_images.zip` : `1688_${detail.order.orderId}_product-${folders[0]!.folder}_images.zip`;
      return new Response(new Uint8Array(createZip(files)), {
        headers: { "content-type": "application/zip", "content-disposition": `attachment; filename="${name}"` },
      });
    })
    .delete("/orders/:id", async (c) => {
      if (!(await repo.deleteOrder(c.req.param("id")))) return c.json({ error: "Order not found" }, 404);
      return c.json({ ok: true });
    })
    .patch("/orders/:id", async (c) => {
      const body = updateOrderInputsRequestSchema.safeParse(await c.req.json().catch(() => null));
      if (!body.success) return c.json({ error: "Invalid request", details: body.error.issues }, 400);
      const orderId = c.req.param("id");
      const { expectedVersion, ...inputs } = body.data;
      const result = await repo.updateOrderInputs(orderId, inputs, expectedVersion === undefined ? {} : { expectedVersion });
      if (result.status === "not_found") return c.json({ error: "Order not found" }, 404);
      if (result.status === "version_conflict") return c.json({ error: "version_conflict", message: "Đơn hàng vừa được người khác sửa, hãy tải lại." }, 409);
      return c.json(await getOrderDetail(repo, orderId));
    });
}

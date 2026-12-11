import { updateOrderInputsRequestSchema } from "@cucbong/core";
import { Hono } from "hono";
import { buildOrderWorkbook } from "../excel/workbook-builder";
import { getAiKey, getSettings } from "../services/settings-service";
import { TranslateError, translateOrder } from "../services/translate-service";
import { getOrderDetail } from "../services/order-service";
import type { AppDeps } from "../app";

export function orderRoutes({ repo, createTranslator, fetchImage }: AppDeps) {
  return new Hono()
    .get("/orders", async (c) => c.json({ orders: await repo.listOrders() }))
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
      const file = await buildOrderWorkbook(detail, settings, fetchImage);
      const day = new Date().toISOString().slice(0, 10).replaceAll("-", "");
      return new Response(new Uint8Array(file), {
        headers: {
          "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "content-disposition": `attachment; filename="1688_${detail.order.orderId}_${day}.xlsx"`,
        },
      });
    })
    .patch("/orders/:id", async (c) => {
      const body = updateOrderInputsRequestSchema.safeParse(await c.req.json().catch(() => null));
      if (!body.success) return c.json({ error: "Invalid request", details: body.error.issues }, 400);
      const orderId = c.req.param("id");
      if (!(await repo.updateOrderInputs(orderId, body.data))) return c.json({ error: "Order not found" }, 404);
      return c.json(await getOrderDetail(repo, orderId));
    });
}

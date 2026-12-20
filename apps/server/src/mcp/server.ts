import {
  getOrderProductsInputSchema,
  getOrderProductsOutputSchema,
  getSeoGuidelinesInputSchema,
  getSeoGuidelinesOutputSchema,
  listOrdersInputSchema,
  listOrdersOutputSchema,
  saveSeoContentInputSchema,
  saveSeoContentOutputSchema,
} from "@cucbong/core";
import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { Repository } from "../db/repository";
import type { SeoRepository } from "../db/seo-repository";
import { getProductsNeedingSeo, getSeoGuidelines, listOrdersForSeo, saveContent } from "../services/seo-service";
import { fitProducts } from "./fit-result";

export interface McpDeps {
  repo: Repository;
  seo: SeoRepository;
  now: () => Date;
}

const asText = (value: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(value) }] });
// An error the AI can read and act on, not a crash.
const asError = (message: string) => ({ isError: true, content: [{ type: "text" as const, text: message }] });

// The only place that knows MCP. Four tools and one prompt, each a thin call into the SEO service.
// Built for every request (stateless), so it keeps nothing between calls.
export function buildMcpServer({ repo, seo, now }: McpDeps): McpServer {
  const server = new McpServer({ name: "cucbong-inbound", version: "1.0.0" });

  server.registerTool(
    "list_orders",
    {
      description: "Liệt kê các đơn hàng gần đây: mã đơn, ngày thanh toán, số sản phẩm và số sản phẩm còn thiếu nội dung SEO. Không có thông tin liên hệ.",
      inputSchema: listOrdersInputSchema,
      annotations: { readOnlyHint: true },
    },
    async ({ limit }) => asText(listOrdersOutputSchema.parse({ orders: await listOrdersForSeo(repo, seo, limit) })),
  );

  server.registerTool(
    "get_order_products",
    {
      description: "Lấy các sản phẩm của một đơn: tên gốc, thông số và phân loại. Mặc định chỉ trả sản phẩm chưa có nội dung SEO.",
      inputSchema: getOrderProductsInputSchema,
      annotations: { readOnlyHint: true },
    },
    async ({ orderId, onlyMissing }) => {
      const products = await getProductsNeedingSeo(repo, seo, orderId, onlyMissing);
      if (!products) return asError(`Không tìm thấy đơn hàng ${orderId}. Dùng list_orders để xem mã đơn.`);
      return asText(getOrderProductsOutputSchema.parse(fitProducts(orderId, products)));
    },
  );

  server.registerTool(
    "get_seo_guidelines",
    {
      description: "Lấy quy tắc viết tên và mô tả sản phẩm Shopee (công thức, giới hạn ký tự, từ khóa ưu tiên của shop). Đọc trước khi viết.",
      inputSchema: getSeoGuidelinesInputSchema,
      annotations: { readOnlyHint: true },
    },
    async () => asText(getSeoGuidelinesOutputSchema.parse(await getSeoGuidelines(repo))),
  );

  server.registerTool(
    "save_seo_content",
    {
      description:
        "Lưu tên và mô tả SEO cho tối đa 10 sản phẩm của một đơn. Sản phẩm đã có nội dung sẽ được giữ nguyên trừ khi overwrite = true. Mục bị từ chối kèm lý do: sửa rồi gửi lại.",
      inputSchema: saveSeoContentInputSchema,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    },
    async ({ orderId, items, overwrite }) =>
      asText(saveSeoContentOutputSchema.parse({ results: await saveContent(repo, seo, orderId, items, overwrite, now()) })),
  );

  server.registerPrompt(
    "write_seo_for_order",
    {
      title: "Viết SEO cho một đơn hàng",
      description: "Viết tên và mô tả Shopee cho các sản phẩm chưa có nội dung của một đơn, rồi lưu lại.",
      argsSchema: z.object({ orderId: z.string().min(1).describe("Mã đơn hàng 1688") }),
    },
    ({ orderId }) => ({
      messages: [
        {
          role: "user" as const,
          content: {
            type: "text" as const,
            text: [
              `Viết tên và mô tả Shopee cho đơn ${orderId}. Làm lần lượt:`,
              "1. Gọi get_seo_guidelines và làm đúng theo quy tắc.",
              `2. Gọi get_order_products với orderId ${orderId} để lấy các sản phẩm chưa có nội dung.`,
              "3. Viết nội dung theo từng nhóm 3-5 sản phẩm, chỉ dựa trên dữ liệu được cung cấp, không bịa thông số.",
              `4. Gọi save_seo_content với orderId ${orderId} cho từng nhóm. Mục nào bị rejected thì sửa theo reason và gửi lại, tối đa 3 lần.`,
              "5. Khi xong, báo số sản phẩm đã lưu và liệt kê sản phẩm còn lỗi kèm lý do. Không dùng overwrite trừ khi tôi yêu cầu.",
            ].join("\n"),
          },
        },
      ],
    }),
  );

  return server;
}

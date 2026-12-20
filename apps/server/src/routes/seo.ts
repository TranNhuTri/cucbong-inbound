import { updateSeoContentRequestSchema, updateSeoContentResponseSchema } from "@cucbong/core";
import { Hono } from "hono";
import type { AppContext } from "../app";
import { authenticate, type AuthEnv } from "../middleware/auth";
import { apiError } from "../middleware/errors";
import { updateContent } from "../services/seo-service";

// A person edits a product's SEO name and description in the web app. Last write wins (no version in the MVP).
// A web session only: the AI client saves through /mcp, where an existing text is protected unless it asks to overwrite.
export function seoRoutes({ repo, seo, accounts, now }: AppContext) {
  const session = authenticate({ accounts, now }, ["session"]);

  return new Hono<AuthEnv>().patch("/products/:id/seo", session, async (c) => {
    const body = updateSeoContentRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return apiError(c, 400, "validation", "Tên hoặc mô tả không hợp lệ");
    const view = await updateContent(repo, seo, c.req.param("id"), body.data, now());
    // No such product, or only one field sent for a product that has no content yet.
    if (!view) return apiError(c, 404, "not_found", "Không tìm thấy nội dung SEO của sản phẩm này");
    return c.json(updateSeoContentResponseSchema.parse({ seo: view }));
  });
}

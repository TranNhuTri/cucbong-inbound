import { ingestRequestSchema } from "@cucbong/core";
import { Hono } from "hono";
import type { AppContext } from "../app";
import { authenticate, type AuthEnv } from "../middleware/auth";
import { apiError } from "../middleware/errors";
import { ParseError } from "../parsers/1688/parse-error";
import { ingest } from "../services/ingest-service";

// Only the extension calls this, with its owner's token.
export function ingestRoutes({ repo, accounts, now }: AppContext) {
  return new Hono<AuthEnv>().post("/ingest", authenticate({ accounts, now }, ["token"]), async (c) => {
    const body = ingestRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return apiError(c, 400, "validation", "Dữ liệu gửi lên không hợp lệ");

    try {
      return c.json(await ingest(repo, body.data, c.get("user").id));
    } catch (error) {
      if (error instanceof ParseError) return apiError(c, 422, "validation", error.message);
      throw error;
    }
  });
}

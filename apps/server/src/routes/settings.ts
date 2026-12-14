import { updateSettingsRequestSchema } from "@cucbong/core";
import { Hono } from "hono";
import type { AppContext } from "../app";
import { authenticate, requireManager, type AuthEnv } from "../middleware/auth";
import { apiError } from "../middleware/errors";
import { getSettings, updateSettings } from "../services/settings-service";

// The exchange rate and margin are shared by the whole shop: everyone reads, only managers change.
export function settingsRoutes({ repo, accounts, now }: AppContext) {
  const session = authenticate({ accounts, now }, ["session"]);

  return new Hono<AuthEnv>()
    .get("/settings", session, async (c) => c.json(await getSettings(repo)))
    .put("/settings", session, requireManager, async (c) => {
      const body = updateSettingsRequestSchema.safeParse(await c.req.json().catch(() => null));
      if (!body.success) return apiError(c, 400, "validation", "Cài đặt không hợp lệ");
      // AI is not part of M4 (D4); the field stays in the shared schema until M2 decides.
      if (body.data.aiKey !== undefined) return apiError(c, 400, "validation", "Khóa AI chưa được dùng ở phiên bản này");
      return c.json(await updateSettings(repo, body.data));
    });
}

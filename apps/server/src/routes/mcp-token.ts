import { mcpTokenCreatedSchema, mcpTokenInfoSchema } from "@cucbong/core";
import { Hono } from "hono";
import { z } from "zod";
import type { AppContext } from "../app";
import { generateToken, hashToken, tokenHint } from "../auth/tokens";
import { authenticate, requireManager, type AuthEnv } from "../middleware/auth";
import { apiError } from "../middleware/errors";

// Each person has one token for their AI client. It is shown once, when created; creating a new one replaces it.
// Only a signed-in web session may manage tokens, so a leaked token cannot create or extend access.
export function mcpTokenRoutes({ accounts, now }: AppContext) {
  const session = authenticate({ accounts, now }, ["session"]);

  return new Hono<AuthEnv>()
    .post("/me/mcp-token", session, async (c) => {
      const token = generateToken();
      const createdAt = now();
      await accounts.saveMcpToken({ tokenHash: hashToken(token), userId: c.get("user").id, hint: tokenHint(token), now: createdAt });
      return c.json(mcpTokenCreatedSchema.parse({ token, hint: tokenHint(token), createdAt: createdAt.toISOString() }), 201);
    })
    .get("/me/mcp-token", session, async (c) => {
      const info = await accounts.getMcpTokenInfo(c.get("user").id);
      return info ? c.json(mcpTokenInfoSchema.parse(info)) : apiError(c, 404, "not_found", "Chưa có token kết nối AI");
    })
    .delete("/me/mcp-token", session, async (c) => {
      await accounts.revokeMcpToken(c.get("user").id, now());
      return c.json({ ok: true });
    })
    // A manager can cut off anyone's AI access (for example a lost laptop).
    .delete("/users/:id/mcp-token", session, requireManager, async (c) => {
      // An id that is not a UUID cannot belong to anyone (and the database would refuse the query).
      const id = z.uuid().safeParse(c.req.param("id"));
      const user = id.success ? await accounts.getUser(id.data) : undefined;
      if (!user) return apiError(c, 404, "not_found", "Không tìm thấy tài khoản");
      await accounts.revokeMcpToken(user.id, now());
      return c.json({ ok: true });
    });
}

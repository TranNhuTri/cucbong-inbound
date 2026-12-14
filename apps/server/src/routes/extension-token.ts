import { extensionTokenCreatedSchema, extensionTokenInfoSchema } from "@cucbong/core";
import { Hono } from "hono";
import type { AppContext } from "../app";
import { generateToken, hashToken, tokenHint } from "../auth/tokens";
import { authenticate, type AuthEnv } from "../middleware/auth";
import { apiError } from "../middleware/errors";

// Each person has one token for their own extension. It is shown once, when created.
export function extensionTokenRoutes({ accounts, now }: AppContext) {
  const session = authenticate({ accounts, now }, ["session"]);

  return new Hono<AuthEnv>()
    .post("/me/extension-token", session, async (c) => {
      const token = generateToken();
      const createdAt = now();
      await accounts.saveExtensionToken({ tokenHash: hashToken(token), userId: c.get("user").id, hint: tokenHint(token), now: createdAt });
      return c.json(extensionTokenCreatedSchema.parse({ token, hint: tokenHint(token), createdAt: createdAt.toISOString() }), 201);
    })
    .get("/me/extension-token", session, async (c) => {
      const info = await accounts.getExtensionTokenInfo(c.get("user").id);
      return info ? c.json(extensionTokenInfoSchema.parse(info)) : apiError(c, 404, "not_found", "Chưa ghép nối tiện ích");
    })
    .delete("/me/extension-token", session, async (c) => {
      await accounts.revokeExtensionToken(c.get("user").id, now());
      return c.json({ ok: true });
    });
}

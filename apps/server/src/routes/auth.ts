import { sessionResponseSchema, setPasswordRequestSchema, signInRequestSchema } from "@cucbong/core";
import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import { hashToken } from "../auth/tokens";
import type { AppContext } from "../app";
import { authenticate, clearSessionCookie, clientIp, SESSION_COOKIE, setSessionCookie, type AuthEnv } from "../middleware/auth";
import { apiError } from "../middleware/errors";
import { setPasswordFromInvite, signIn } from "../services/auth-service";

export function authRoutes(context: AppContext) {
  const { accounts, attempts, config, now } = context;
  const session = authenticate({ accounts, now }, ["session"]);

  return new Hono<AuthEnv>()
    .post("/auth/sign-in", async (c) => {
      const body = signInRequestSchema.safeParse(await c.req.json().catch(() => null));
      if (!body.success) return apiError(c, 400, "validation", "Email hoặc mật khẩu không hợp lệ");

      const result = await signIn({ accounts, attempts }, { ...body.data, ip: clientIp(c, config.trustProxy) }, now());
      if (result.status === "rate_limited") {
        c.header("Retry-After", String(result.retryAfterSeconds));
        return apiError(c, 429, "rate_limited", "Bạn đã nhập sai nhiều lần, hãy thử lại sau ít phút");
      }
      if (result.status === "invalid") return apiError(c, 401, "unauthorized", "Email hoặc mật khẩu không đúng");
      setSessionCookie(c, result.sessionToken, config.appOrigin);
      return c.json(sessionResponseSchema.parse({ user: result.user }));
    })
    .post("/auth/sign-out", async (c) => {
      const cookie = getCookie(c, SESSION_COOKIE);
      if (cookie) await accounts.deleteSession(hashToken(cookie));
      clearSessionCookie(c);
      return c.json({ ok: true });
    })
    // The invite or reset link carries the token after "#"; the web app sends it here in the body.
    .post("/auth/set-password", async (c) => {
      const body = setPasswordRequestSchema.safeParse(await c.req.json().catch(() => null));
      if (!body.success) return apiError(c, 400, "validation", "Mật khẩu cần có ít nhất 10 ký tự");
      const result = await setPasswordFromInvite({ accounts, attempts }, body.data, now());
      if (result.status === "invalid") return apiError(c, 400, "invite_invalid", "Liên kết đã hết hạn hoặc đã được dùng");
      setSessionCookie(c, result.sessionToken, config.appOrigin);
      return c.json(sessionResponseSchema.parse({ user: result.user }));
    })
    .get("/me", session, (c) => c.json(sessionResponseSchema.parse({ user: c.get("user") })));
}

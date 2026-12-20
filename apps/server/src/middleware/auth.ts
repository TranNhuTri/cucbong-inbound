import type { User } from "@cucbong/core";
import type { Context, MiddlewareHandler } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { getConnInfo } from "@hono/node-server/conninfo";
import { hashToken } from "../auth/tokens";
import type { AccountRepository } from "../db/account-repository";
import { SESSION_ABSOLUTE_MS, SESSION_IDLE_MS } from "../services/auth-service";
import { apiError } from "./errors";

export interface AuthEnv {
  Variables: { user: User };
}

export const SESSION_COOKIE = "cb_session";

interface AuthDeps {
  accounts: AccountRepository;
  now: () => Date;
}

// "session": the web app's cookie. "token": the extension's bearer token. A route says which it accepts;
// a bearer token never works on a session-only route.
type Way = "session" | "token";

export function authenticate(deps: AuthDeps, ways: Way[]): MiddlewareHandler<AuthEnv> {
  return async (c, next) => {
    const now = deps.now();
    const bearer = /^Bearer\s+(.+)$/i.exec(c.req.header("authorization") ?? "")?.[1];
    const cookie = getCookie(c, SESSION_COOKIE);
    let user: User | undefined;
    if (bearer && ways.includes("token")) user = await deps.accounts.findUserByExtensionToken(hashToken(bearer), now);
    else if (!bearer && cookie && ways.includes("session")) user = await deps.accounts.getSessionUser(hashToken(cookie), now, SESSION_IDLE_MS);
    if (!user) return apiError(c, 401, "unauthorized", "Bạn cần đăng nhập");
    c.set("user", user);
    await next();
  };
}

// The AI client's bearer token on /mcp. Never a cookie, so the web app's CSRF Origin rule cannot be bypassed,
// and an extension token or session never works here.
export function authenticateMcp(deps: AuthDeps): MiddlewareHandler<AuthEnv> {
  return async (c, next) => {
    const bearer = /^Bearer\s+(.+)$/i.exec(c.req.header("authorization") ?? "")?.[1];
    const user = bearer ? await deps.accounts.findUserByMcpToken(hashToken(bearer), deps.now()) : undefined;
    if (!user) return apiError(c, 401, "unauthorized", "Cần token MCP hợp lệ");
    c.set("user", user);
    await next();
  };
}

export const requireManager: MiddlewareHandler<AuthEnv> = async (c, next) => {
  if (c.get("user").role !== "manager") return apiError(c, 403, "forbidden", "Chỉ quản lý mới được làm việc này");
  await next();
};

export function setSessionCookie(c: Context, sessionToken: string, appOrigin: string): void {
  setCookie(c, SESSION_COOKIE, sessionToken, {
    httpOnly: true,
    sameSite: "Lax",
    secure: appOrigin.startsWith("https://"),
    path: "/",
    maxAge: SESSION_ABSOLUTE_MS / 1000,
  });
}

export function clearSessionCookie(c: Context): void {
  deleteCookie(c, SESSION_COOKIE, { path: "/" });
}

// Behind a proxy (Render) the last X-Forwarded-For entry is the address the proxy itself saw; the ones before it
// can be written by the client. Without a proxy the header is ignored.
export function clientIp(c: Context, trustProxy: boolean): string {
  if (trustProxy) {
    const last = c.req.header("x-forwarded-for")?.split(",").at(-1)?.trim();
    if (last) return last;
  }
  try {
    return getConnInfo(c).remote.address ?? "unknown";
  } catch {
    return "unknown";
  }
}

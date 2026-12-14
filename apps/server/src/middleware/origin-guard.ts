import type { MiddlewareHandler } from "hono";
import { apiError } from "./errors";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

// CSRF protection (D15): a request that changes data and does not carry the extension's bearer token
// (so it relies on the cookie) must come from our own page. Browsers always send Origin on such requests.
export function originGuard(appOrigin: string): MiddlewareHandler {
  return async (c, next) => {
    const usesToken = /^Bearer\s/i.test(c.req.header("authorization") ?? "");
    if (!SAFE_METHODS.has(c.req.method) && !usesToken && c.req.header("origin") !== appOrigin) {
      return apiError(c, 403, "forbidden", "Yêu cầu không đến từ trang của ứng dụng");
    }
    await next();
  };
}

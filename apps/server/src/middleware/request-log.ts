import type { MiddlewareHandler } from "hono";
import { matchedRoutes } from "hono/route";
import type { AuthEnv } from "./auth";

// The route that answered, without wildcard middleware (/api/*, /*): "/api/orders/:id", or "(web app)" for static files.
function routeOf(routes: { path: string }[]): string {
  return routes.filter((route) => !route.path.includes("*")).at(-1)?.path ?? "(web app)";
}

// One line per request with ids only: the route pattern (not the real path, which can hold an order id),
// the status, the time and who. Never a body, header, cookie, email or token (Render shows logs unredacted).
export function requestLog(log: (line: string) => void): MiddlewareHandler<AuthEnv> {
  return async (c, next) => {
    const start = Date.now();
    await next();
    log(`${c.req.method} ${routeOf(matchedRoutes(c))} ${c.res.status} ${Date.now() - start}ms user=${c.get("user")?.id ?? "-"}`);
  };
}

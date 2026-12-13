import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { join, relative } from "node:path";
import { cors } from "hono/cors";
import { APP_VERSION } from "./config";
import type { Repository } from "./db/repository";
import type { ImageFetcher } from "./images/product-images";
import type { Translator } from "./ai/translator";
import { ingestRoutes } from "./routes/ingest";
import { orderRoutes } from "./routes/orders";
import { settingsRoutes } from "./routes/settings";

export interface AppDeps {
  repo: Repository;
  pairingToken: string;
  // Builds a translator from the stored AI key; tests pass a fake one.
  createTranslator: (apiKey: string) => Translator;
  // Downloads one product photo; tests pass a fake one.
  fetchImage: ImageFetcher;
  // Folder with the built web app (apps/web/dist). Left out in tests and when the web app is not built.
  webDir?: string;
}

// Browser pages of other sites must not talk to this server; the extension and our own pages may.
export function isAllowedOrigin(origin: string): boolean {
  return /^chrome-extension:\/\//.test(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

// Builds the app without listening, so tests can call it directly.
export function createApp(deps: AppDeps) {
  const app = new Hono();

  app.use("/api/*", cors({ origin: (origin) => (isAllowedOrigin(origin) ? origin : null), allowHeaders: ["Authorization", "Content-Type"] }));
  app.use("/api/*", async (c, next) => {
    const origin = c.req.header("origin");
    if (origin && !isAllowedOrigin(origin)) return c.json({ error: "Origin not allowed" }, 403);
    await next();
  });

  app.get("/api/health", (c) => c.json({ ok: true, version: APP_VERSION }));
  app.route("/api", ingestRoutes(deps));
  app.route("/api", orderRoutes(deps));
  app.route("/api", settingsRoutes(deps));

  if (deps.webDir) {
    // serveStatic wants a path relative to the working folder.
    const root = relative(process.cwd(), deps.webDir) || ".";
    app.use("/*", serveStatic({ root }));
    app.get("*", serveStatic({ path: join(root, "index.html") }));
  }
  return app;
}

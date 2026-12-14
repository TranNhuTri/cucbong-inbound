import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { join, relative } from "node:path";
import { APP_VERSION, type ServerConfig } from "./config";
import type { AccountRepository } from "./db/account-repository";
import type { Repository } from "./db/repository";
import type { SignInAttemptRepository } from "./db/sign-in-attempt-repository";
import type { SnapshotLockRepository } from "./db/snapshot-lock-repository";
import type { ImageFetcher } from "./images/product-images";
import { type AuthEnv } from "./middleware/auth";
import { originGuard } from "./middleware/origin-guard";
import { requestLog } from "./middleware/request-log";
import { securityHeaders } from "./middleware/security-headers";
import { authRoutes } from "./routes/auth";
import { extensionTokenRoutes } from "./routes/extension-token";
import { ingestRoutes } from "./routes/ingest";
import { orderRoutes } from "./routes/orders";
import { settingsRoutes } from "./routes/settings";
import { snapshotLockRoutes } from "./routes/snapshot-lock";
import { userRoutes } from "./routes/users";

export interface AppDeps {
  repo: Repository;
  accounts: AccountRepository;
  lock: SnapshotLockRepository;
  attempts: SignInAttemptRepository;
  config: Pick<ServerConfig, "appOrigin" | "trustProxy">;
  // Downloads one product photo; tests pass a fake one. Goes away when the extension downloads the photos (T6).
  fetchImage: ImageFetcher;
  // Folder with the built web app (apps/web/dist). Left out in tests and when the web app is not built.
  webDir?: string;
  // Tests set the clock and capture the log.
  now?: () => Date;
  log?: (line: string) => void;
}

// What the routes get: the same, with the clock and the log filled in.
export type AppContext = Required<Omit<AppDeps, "webDir">>;

// Builds the app without listening, so tests can call it directly.
export function createApp(deps: AppDeps) {
  const context: AppContext = { ...deps, now: deps.now ?? (() => new Date()), log: deps.log ?? console.log };
  const { appOrigin } = deps.config;
  const app = new Hono<AuthEnv>();

  app.use("*", securityHeaders(appOrigin));
  app.use("/api/*", requestLog(context.log));
  // The web app is served from our own origin; the extension may call with its bearer token.
  app.use("/api/*", cors({ origin: (origin) => (origin === appOrigin || origin.startsWith("chrome-extension://") ? origin : null), allowHeaders: ["Authorization", "Content-Type"] }));
  app.use("/api/*", originGuard(appOrigin));

  app.get("/api/health", (c) => c.json({ ok: true, version: APP_VERSION }));
  app.route("/api", authRoutes(context));
  app.route("/api", userRoutes(context));
  app.route("/api", extensionTokenRoutes(context));
  app.route("/api", ingestRoutes(context));
  app.route("/api", orderRoutes(context));
  app.route("/api", settingsRoutes(context));
  app.route("/api", snapshotLockRoutes(context));

  if (deps.webDir) {
    // serveStatic wants a path relative to the working folder.
    const root = relative(process.cwd(), deps.webDir) || ".";
    app.use("/*", serveStatic({ root }));
    app.get("*", serveStatic({ path: join(root, "index.html") }));
  }
  return app;
}

import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { join, relative } from "node:path";
import { APP_VERSION, type ServerConfig } from "./config";
import type { AccountRepository } from "./db/account-repository";
import type { Repository } from "./db/repository";
import type { SeoRepository } from "./db/seo-repository";
import type { SignInAttemptRepository } from "./db/sign-in-attempt-repository";
import type { SnapshotLockRepository } from "./db/snapshot-lock-repository";
import { type AuthEnv } from "./middleware/auth";
import { originGuard } from "./middleware/origin-guard";
import { requestLog } from "./middleware/request-log";
import { securityHeaders } from "./middleware/security-headers";
import { authRoutes } from "./routes/auth";
import { extensionTokenRoutes } from "./routes/extension-token";
import { ingestRoutes } from "./routes/ingest";
import { mcpRoutes } from "./routes/mcp";
import { mcpTokenRoutes } from "./routes/mcp-token";
import { orderRoutes } from "./routes/orders";
import { seoRoutes } from "./routes/seo";
import { settingsRoutes } from "./routes/settings";
import { snapshotLockRoutes } from "./routes/snapshot-lock";
import { userRoutes } from "./routes/users";

export interface AppDeps {
  repo: Repository;
  seo: SeoRepository;
  accounts: AccountRepository;
  lock: SnapshotLockRepository;
  attempts: SignInAttemptRepository;
  config: Pick<ServerConfig, "appOrigin" | "trustProxy">;
  // Folder with the built web app (apps/web/dist). Left out in tests and when the web app is not built.
  webDir?: string;
  // Requests per window for one MCP token; tests lower it.
  mcpRateLimit?: { max: number; windowMs: number };
  // Tests set the clock and capture the log.
  now?: () => Date;
  log?: (line: string) => void;
}

// What the routes get: the same, with the clock and the log filled in.
export type AppContext = Required<Omit<AppDeps, "webDir" | "mcpRateLimit">>;

// Builds the app without listening, so tests can call it directly.
export function createApp(deps: AppDeps) {
  const { mcpRateLimit, ...rest } = deps;
  const context: AppContext = { ...rest, now: deps.now ?? (() => new Date()), log: deps.log ?? console.log };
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
  app.route("/api", mcpTokenRoutes(context));
  app.route("/api", ingestRoutes(context));
  app.route("/api", orderRoutes(context));
  app.route("/api", seoRoutes(context));
  app.route("/api", settingsRoutes(context));
  app.route("/api", snapshotLockRoutes(context));

  // The AI client's endpoint is not under /api: no cookie, no CORS, no web Origin check.
  app.route("/", mcpRoutes(context, mcpRateLimit));

  if (deps.webDir) {
    // Unknown API paths must not fall through to the SPA.
    app.get("/api/*", (c) => c.notFound());
    // serveStatic wants a path relative to the working folder.
    const root = relative(process.cwd(), deps.webDir) || ".";
    app.use("/*", serveStatic({ root }));
    app.get("*", serveStatic({ path: join(root, "index.html") }));
  }
  return app;
}

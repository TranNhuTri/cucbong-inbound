import { serve } from "@hono/node-server";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createApp } from "./app";
import { loadConfig } from "./config";
import { createAccountRepository } from "./db/account-repository";
import { openDatabase } from "./db/database";
import { createRepository } from "./db/repository";
import { createSeoRepository } from "./db/seo-repository";
import { createSignInAttemptRepository } from "./db/sign-in-attempt-repository";
import { createSnapshotLockRepository } from "./db/snapshot-lock-repository";

const config = loadConfig();
const db = await openDatabase(config.databaseUrl);

const webDir = fileURLToPath(new URL("../../web/dist", import.meta.url));
const app = createApp({
  repo: createRepository(db),
  seo: createSeoRepository(db),
  accounts: createAccountRepository(db),
  lock: createSnapshotLockRepository(db),
  attempts: createSignInAttemptRepository(db),
  config,
  ...(existsSync(webDir) ? { webDir } : {}),
});

// Behind a proxy (Render) the platform sets the host; on a laptop only this computer can reach the server.
serve({ fetch: app.fetch, port: config.port, hostname: config.trustProxy ? "0.0.0.0" : "127.0.0.1" }, () => {
  console.log(`Cục Bông Inbound: ${config.appOrigin} (port ${config.port})`);
});

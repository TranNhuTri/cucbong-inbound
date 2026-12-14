import { serve } from "@hono/node-server";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createAiSdkTranslator } from "./ai/ai-sdk-translator";
import { createApp } from "./app";
import { downloadImage } from "./images/image-fetcher";
import { loadConfig } from "./config";
import { openDatabase } from "./db/database";
import { createRepository } from "./db/repository";
import { ensurePairingToken } from "./services/settings-service";

const config = loadConfig();
const repo = createRepository(await openDatabase(config.databaseUrl));
const pairingToken = await ensurePairingToken(repo);

const webDir = fileURLToPath(new URL("../../web/dist", import.meta.url));
const app = createApp({
  repo,
  pairingToken,
  createTranslator: createAiSdkTranslator,
  fetchImage: downloadImage,
  ...(existsSync(webDir) ? { webDir } : {}),
});

// Bound to localhost only: nothing else on the network can reach it.
serve({ fetch: app.fetch, port: config.port, hostname: "127.0.0.1" }, () => {
  console.log(`Cục Bông Inbound: http://localhost:${config.port}`);
  console.log(`Pairing token (paste once into the extension popup): ${pairingToken}`);
});

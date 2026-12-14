import { existsSync } from "node:fs";
import { defineConfig } from "wxt";
import { resolveServerUrl, serverMatchPattern } from "./lib/server/build-config";

// WXT reads .env files for the extension code but not for this file, so read them here too (the real environment wins).
function loadEnvFiles(mode: string): void {
  for (const file of [`.env.${mode}.local`, ".env.local", `.env.${mode}`, ".env"]) if (existsSync(file)) process.loadEnvFile(file);
}

// Hosts the extension may reach (see docs/engineering/SECURITY.md): the order site, the app it is paired with
// (VITE_SERVER_URL, fixed at build time) and the image CDN. Nothing else, ever.
export default defineConfig({
  manifest: ({ mode }) => {
    loadEnvFiles(mode);    return {
      name: "Cục Bông Inbound",
      description: "Capture paid 1688 order data, send it to the Cục Bông app and download product images.",
      // storage: loop state survives the worker being killed; alarms: watchdog wake-up; downloads: save the image zip.
      permissions: ["storage", "alarms", "downloads"],
      host_permissions: ["*://*.1688.com/*", serverMatchPattern(resolveServerUrl({ ...process.env, MODE: mode })), "*://*.alicdn.com/*"],
    };
  },
});

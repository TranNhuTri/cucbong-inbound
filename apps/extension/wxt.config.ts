import { defineConfig } from "wxt";

// P0 spike: 1688 only. No other host permissions, ever (see docs/engineering/SECURITY.md).
export default defineConfig({
  manifest: {
    name: "Cục Bông Inbound (spike)",
    description: "Capture paid 1688 order data for local processing.",
    host_permissions: ["*://*.1688.com/*"],
  },
});

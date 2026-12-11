import { defineConfig } from "wxt";

// The order site and the local server only. No other host permissions, ever (see docs/engineering/SECURITY.md).
export default defineConfig({
  manifest: {
    name: "Cục Bông Inbound",
    description: "Capture paid 1688 order data and send it to the local Cục Bông server.",
    // storage: loop state survives the worker being killed; alarms: watchdog wake-up.
    permissions: ["storage", "alarms"],
    // localhost / 127.0.0.1 (any port): the local server that receives the captured data.
    host_permissions: ["*://*.1688.com/*", "http://localhost/*", "http://127.0.0.1/*"],
  },
});

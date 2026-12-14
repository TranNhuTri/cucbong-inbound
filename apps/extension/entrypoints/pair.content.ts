import { PAIR_ACK_TYPE, pairMessageSchema } from "@cucbong/core";
import { resolveServerUrl, serverMatchPattern } from "../lib/server/build-config";
import { saveServerSettings } from "../lib/server/server-settings";

// Runs only on the app's own pages. The web app posts the new token here after "Ghép nối tiện ích";
// we store it and answer, so the person never copies a token by hand. Nothing here reads the page.
export default defineContentScript({
  matches: [serverMatchPattern(resolveServerUrl(import.meta.env))],
  runAt: "document_idle",
  main() {
    window.addEventListener("message", (event: MessageEvent) => {
      // Only this very page, on its own origin (not an iframe, not another site).
      if (event.source !== window || event.origin !== location.origin) return;
      const message = pairMessageSchema.safeParse(event.data);
      // The address in the message must be the page's own origin, so a token can never point at another server.
      if (!message.success || new URL(message.data.serverUrl).origin !== location.origin) return;
      void saveServerSettings({ serverUrl: location.origin, token: message.data.token }).then(() => {
        window.postMessage({ type: PAIR_ACK_TYPE }, location.origin);
      });
    });
  },
});

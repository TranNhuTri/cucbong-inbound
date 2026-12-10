import { isSuccessBody, isWantedUrl } from "../lib/capture-filter";
import { HOOK_SOURCE, type HookMessage } from "../lib/messages";
import { observeFetch, observeXhr, type ObservedResponse } from "../lib/network-observer";

// P0/T2: runs in the page's own JS world so it can observe fetch / XHR.
// Wiring only: what to observe lives in lib/network-observer.ts, what to keep in lib/capture-filter.ts.
export default defineContentScript({
  matches: ["*://*.1688.com/*"],
  runAt: "document_start",
  world: "MAIN",
  main() {
    const forward = ({ url, method, status, text }: ObservedResponse) => {
      if (!isWantedUrl(url) || !isSuccessBody(text)) return;
      const msg: HookMessage = {
        source: HOOK_SOURCE,
        entry: { url, method, status, body: text, timestamp: new Date().toISOString() },
      };
      window.postMessage(msg, location.origin);
    };

    observeFetch(forward);
    observeXhr(forward);
    console.log("[cucbong] network hook installed");
  },
});

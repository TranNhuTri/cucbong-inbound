import { isBlockedBody, isSuccessBody, isWantedUrl } from "../lib/capture/capture-filter";
import { HOOK_SOURCE, type HookMessage } from "../lib/messages";
import { observeFetch, observeXhr, type ObservedResponse } from "../lib/capture/network-observer";

// P0/T2: runs in the page's own JS world so it can observe fetch / XHR.
// Wiring only: what to observe lives in lib/network-observer.ts, what to keep in lib/capture-filter.ts.
export default defineContentScript({
  matches: ["*://*.1688.com/*"],
  runAt: "document_start",
  world: "MAIN",
  main() {
    const forward = ({ url, method, status, text }: ObservedResponse) => {
      if (!isWantedUrl(url)) return;
      const msg: HookMessage | null = isSuccessBody(text)
        ? {
            source: HOOK_SOURCE,
            kind: "entry",
            entry: { url, method, status, body: text, timestamp: new Date().toISOString() },
          }
        : isBlockedBody(text)
          ? { source: HOOK_SOURCE, kind: "blocked" }
          : null;
      if (msg) window.postMessage(msg, location.origin);
    };

    observeFetch(forward);
    observeXhr(forward);
    console.log("[cucbong] network hook installed");
  },
});

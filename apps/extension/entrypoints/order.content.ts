import { CaptureStore } from "../lib/capture-store";
import {
  HOOK_SOURCE,
  type EntriesResponse,
  type HookMessage,
  type PopupRequest,
} from "../lib/messages";

// P0/T2: isolated-world content script. Receives responses from the MAIN-world hook,
// keeps them in memory (cleared on page reload) and serves them to the popup.
// Matches broadly on purpose; narrow to the real order detail URL after T3.
export default defineContentScript({
  matches: ["*://*.1688.com/*"],
  runAt: "document_start",
  main() {
    const store = new CaptureStore();

    window.addEventListener("message", (event: MessageEvent<HookMessage>) => {
      if (event.source !== window || event.data?.source !== HOOK_SOURCE) return;
      store.add(event.data.entry);
    });

    // One handler per request type: a new PopupRequest variant fails to compile until handled here.
    const handlers: { [K in PopupRequest["type"]]: () => unknown } = {
      "get-entries": (): EntriesResponse => ({ pageUrl: location.href, entries: store.list() }),
      "clear-entries": () => {
        store.clear();
        return { ok: true };
      },
    };

    browser.runtime.onMessage.addListener((req: PopupRequest, _sender, sendResponse) => {
      sendResponse(handlers[req.type]());
    });

    console.log("[cucbong] content script loaded", location.href);
  },
});

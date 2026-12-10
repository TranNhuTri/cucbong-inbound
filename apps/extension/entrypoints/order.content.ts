import {
  HOOK_SOURCE,
  type CapturedEntry,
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
    const entries: CapturedEntry[] = [];

    window.addEventListener("message", (event: MessageEvent<HookMessage>) => {
      if (event.source !== window || event.data?.source !== HOOK_SOURCE) return;
      entries.push(event.data.entry);
    });

    browser.runtime.onMessage.addListener((req: PopupRequest, _sender, sendResponse) => {
      if (req.type === "get-entries") {
        const res: EntriesResponse = { pageUrl: location.href, entries };
        sendResponse(res);
      } else if (req.type === "clear-entries") {
        entries.length = 0;
        sendResponse({ ok: true });
      }
    });

    console.log("[cucbong] content script loaded", location.href);
  },
});

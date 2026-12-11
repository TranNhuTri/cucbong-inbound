import { watchCaptcha } from "../lib/snapshot/captcha-detector";
import { isSnapshotUrl } from "../lib/capture/capture-filter";
import { CaptureStore } from "../lib/capture/capture-store";
import {
  HOOK_SOURCE,
  type EntriesResponse,
  type BackgroundRequest,
  type HookMessage,
  type PopupRequest,
} from "../lib/messages";
import { SNAPSHOT_CONFIG } from "../lib/snapshot/snapshot-config";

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
      const msg = event.data;
      if (msg.kind === "blocked") return notifyBackground({ type: "captcha-detected" });
      store.add(msg.entry);
      // The snapshot loop (background worker) is waiting for this response.
      if (isSnapshotUrl(msg.entry.url)) notifyBackground({ type: "snapshot-captured", entry: msg.entry });
    });

    // Only the tab the loop opened watches for the captcha popup.
    void browser.runtime
      .sendMessage({ type: "job-tab-check" } satisfies BackgroundRequest)
      .then((isJobTab) => {
        if (isJobTab === true) {
          watchCaptcha(
            () => notifyBackground({ type: "captcha-detected" }),
            SNAPSHOT_CONFIG.captchaPollMs,
            SNAPSHOT_CONFIG.captchaWatchMs,
          );
        }
      })
      .catch(() => {});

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

function notifyBackground(req: BackgroundRequest): void {
  browser.runtime.sendMessage(req).catch(() => {}); // worker restarting: the watchdog covers it
}

import { isSuccessBody, isWantedUrl } from "../lib/capture-filter";
import { HOOK_SOURCE, type CapturedEntry, type HookMessage } from "../lib/messages";

// P0/T2: runs in the page's own JS world so it can wrap fetch / XHR.
// It only OBSERVES responses the page already requested. It never sends requests
// of its own (docs/engineering/SECURITY.md, ADR-009).
export default defineContentScript({
  matches: ["*://*.1688.com/*"],
  runAt: "document_start",
  world: "MAIN",
  main() {
    const emit = (url: string, method: string, status: number, text: string) => {
      // keep only the order / delivery / snapshot APIs, and only successful ones
      if (!isWantedUrl(url) || !isSuccessBody(text)) return;
      const entry: CapturedEntry = {
        url,
        method,
        status,
        body: text,
        size: text.length,
        timestamp: new Date().toISOString(),
      };
      const msg: HookMessage = { source: HOOK_SOURCE, entry };
      window.postMessage(msg, location.origin);
    };

    // --- fetch ---
    const origFetch = window.fetch;
    window.fetch = function (this: unknown, ...args: Parameters<typeof fetch>) {
      const promise = origFetch.apply(this, args);
      promise
        .then((res) => {
          const method =
            (args[1]?.method ?? (args[0] instanceof Request ? args[0].method : "GET")).toUpperCase();
          res
            .clone()
            .text()
            .then((text) => emit(res.url || String(args[0]), method, res.status, text))
            .catch(() => {});
        })
        .catch(() => {});
      return promise; // page gets the untouched original promise
    };

    // --- XMLHttpRequest ---
    const origOpen = XMLHttpRequest.prototype.open;
    const origSend = XMLHttpRequest.prototype.send;
    const meta = new WeakMap<XMLHttpRequest, { method: string; url: string }>();

    XMLHttpRequest.prototype.open = function (
      this: XMLHttpRequest,
      method: string,
      url: string | URL,
      ...rest: unknown[]
    ) {
      meta.set(this, { method: method.toUpperCase(), url: String(url) });
      // @ts-expect-error forward the remaining (overloaded) arguments untouched
      return origOpen.call(this, method, url, ...rest);
    };

    XMLHttpRequest.prototype.send = function (this: XMLHttpRequest, body?: Document | XMLHttpRequestBodyInit | null) {
      this.addEventListener("loadend", () => {
        try {
          const info = meta.get(this);
          let text: string | null = null;
          if (this.responseType === "" || this.responseType === "text") text = this.responseText;
          else if (this.responseType === "json" && this.response != null) text = JSON.stringify(this.response);
          if (text) emit(this.responseURL || info?.url || "", info?.method ?? "GET", this.status, text);
        } catch {
          /* never break the page */
        }
      });
      return origSend.call(this, body);
    };

    console.log("[cucbong] network hook installed");
  },
});

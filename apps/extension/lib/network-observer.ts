// Passive observers for the page's own network traffic (Observer pattern).
// They only READ responses the page already requested and never send requests of
// their own (docs/engineering/SECURITY.md, ADR-009). The page always gets the
// original promise / events untouched, and observer errors never reach the page.

export interface ObservedResponse {
  url: string;
  method: string;
  status: number;
  text: string;
}

export type ResponseListener = (response: ObservedResponse) => void;

export function observeFetch(listener: ResponseListener): void {
  const origFetch = window.fetch;
  window.fetch = function (this: unknown, ...args: Parameters<typeof fetch>) {
    const promise = origFetch.apply(this, args);
    promise
      .then((res) => {
        const [input, init] = args;
        const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
        return res
          .clone()
          .text()
          .then((text) => listener({ url: res.url || String(input), method, status: res.status, text }));
      })
      .catch(() => {});
    return promise;
  };
}

export function observeXhr(listener: ResponseListener): void {
  const origOpen = XMLHttpRequest.prototype.open;
  const origSend = XMLHttpRequest.prototype.send;
  const requests = new WeakMap<XMLHttpRequest, { method: string; url: string }>();

  XMLHttpRequest.prototype.open = function (
    this: XMLHttpRequest,
    method: string,
    url: string | URL,
    ...rest: unknown[]
  ) {
    requests.set(this, { method: method.toUpperCase(), url: String(url) });
    // @ts-expect-error forward the remaining (overloaded) arguments untouched
    return origOpen.call(this, method, url, ...rest);
  };

  XMLHttpRequest.prototype.send = function (this: XMLHttpRequest, body?: Document | XMLHttpRequestBodyInit | null) {
    this.addEventListener("loadend", () => {
      try {
        const text = readResponseText(this);
        if (!text) return;
        const info = requests.get(this);
        listener({
          url: this.responseURL || info?.url || "",
          method: info?.method ?? "GET",
          status: this.status,
          text,
        });
      } catch {
        /* never break the page */
      }
    });
    return origSend.call(this, body);
  };
}

function readResponseText(xhr: XMLHttpRequest): string | null {
  if (xhr.responseType === "" || xhr.responseType === "text") return xhr.responseText;
  if (xhr.responseType === "json" && xhr.response != null) return JSON.stringify(xhr.response);
  return null;
}

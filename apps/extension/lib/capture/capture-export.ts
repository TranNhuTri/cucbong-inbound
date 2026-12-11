import type { CapturedEntry, EntriesResponse } from "../messages";

/** JSON file the popup downloads. Bodies are embedded as parsed JSON (the hook verified they parse). */
export function buildCapturePayload(capture: EntriesResponse, now = new Date()) {
  return {
    pageUrl: capture.pageUrl,
    capturedAt: now.toISOString(),
    entries: capture.entries.map((e) => ({ ...e, body: JSON.parse(e.body) as unknown })),
  };
}

export function captureFileName(now = new Date(), prefix = "1688-capture"): string {
  return `${prefix}-${now.toISOString().replace(/[:.]/g, "-")}.json`;
}

export function entrySizeKb(entry: CapturedEntry): string {
  return (entry.body.length / 1024).toFixed(1);
}

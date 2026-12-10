// P0/T2: shapes shared between the page hook, the content script and the popup.
// Spike-only; real types will live in packages/core (Zod) from M1.

export interface CapturedEntry {
  url: string;
  method: string;
  status: number;
  /** Raw response text (valid JSON, verified by the hook). */
  body: string;
  /** Body length in characters. */
  size: number;
  /** ISO timestamp when the response was observed. */
  timestamp: string;
}

/** window.postMessage envelope: MAIN-world hook -> isolated content script. */
export const HOOK_SOURCE = "cucbong-hook";

export interface HookMessage {
  source: typeof HOOK_SOURCE;
  entry: CapturedEntry;
}

/** runtime messages: popup -> content script. */
export type PopupRequest = { type: "get-entries" } | { type: "clear-entries" };

export interface EntriesResponse {
  pageUrl: string;
  entries: CapturedEntry[];
}

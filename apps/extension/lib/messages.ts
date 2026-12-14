import type { ImageTarget } from "./images/image-target";
// P0/T2: shapes shared between the page hook, the content script and the popup.
// Spike-only; real types will live in packages/core (Zod) from M1.
import type { SnapshotTarget } from "./snapshot/snapshot-targets";

export interface CapturedEntry {
  url: string;
  method: string;
  status: number;
  /** Raw response text (valid JSON, verified by the hook). */
  body: string;
  /** ISO timestamp when the response was observed. */
  timestamp: string;
}

/** window.postMessage envelope: MAIN-world hook -> isolated content script. */
export const HOOK_SOURCE = "cucbong-hook";

export type HookMessage =
  | { source: typeof HOOK_SOURCE; kind: "entry"; entry: CapturedEntry }
  /** The page got an anti-bot answer: a captcha is (about to be) shown. */
  | { source: typeof HOOK_SOURCE; kind: "blocked" };

/** runtime messages: popup -> content script. */
export type PopupRequest = { type: "get-entries" } | { type: "clear-entries" };

export interface EntriesResponse {
  pageUrl: string;
  entries: CapturedEntry[];
}

/** runtime messages -> background worker (snapshot loop). */
export type BackgroundRequest =
  | { type: "snapshot-start"; targets: SnapshotTarget[] }
  | { type: "snapshot-resume" }
  | { type: "snapshot-skip" }
  | { type: "snapshot-stop" }
  /** From a snapshot tab: the `view` response was captured. */
  | { type: "snapshot-captured"; entry: CapturedEntry }
  /** From a snapshot tab: a captcha showed up. */
  | { type: "captcha-detected" }
  /** From any tab on load: is this the tab the loop is waiting on? */
  | { type: "job-tab-check" }
  /** From the page panel or extension popup: download the product's (or the whole order's) images into one zip. */
  | { type: "images-download"; target: ImageTarget };

/** The answer to a request that can be refused (lock taken, wrong token, already busy). */
export type RequestResult = { ok: true } | { ok: false; message: string };

import { IDLE_STATE, type QueueState } from "./snapshot-queue";
import type { CapturedEntry } from "../messages";

// chrome.storage adapter for the loop. Storage (not worker memory) is the source of truth,
// because the MV3 service worker is killed when idle.
const STATE_KEY = "snapshotQueue";
const RESULTS_KEY = "snapshotResults";

/** Captured snapshot responses keyed by `orderEntries[].id`. */
export type SnapshotResults = Record<string, CapturedEntry>;

export async function loadState(): Promise<QueueState> {
  const stored = await browser.storage.local.get(STATE_KEY);
  return (stored[STATE_KEY] as QueueState | undefined) ?? IDLE_STATE;
}

export async function saveState(state: QueueState): Promise<void> {
  await browser.storage.local.set({ [STATE_KEY]: state });
}

export async function loadResults(): Promise<SnapshotResults> {
  const stored = await browser.storage.local.get(RESULTS_KEY);
  return (stored[RESULTS_KEY] as SnapshotResults | undefined) ?? {};
}

export async function saveResult(entryId: string, entry: CapturedEntry): Promise<void> {
  const results = await loadResults();
  await browser.storage.local.set({ [RESULTS_KEY]: { ...results, [entryId]: entry } });
}

export async function clearResults(): Promise<void> {
  await browser.storage.local.remove(RESULTS_KEY);
}

/** Popup subscribes instead of polling. */
export function onSnapshotChange(listener: () => void): void {
  browser.storage.onChanged.addListener((changes) => {
    if (STATE_KEY in changes || RESULTS_KEY in changes) listener();
  });
}

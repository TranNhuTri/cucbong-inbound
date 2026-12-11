import type { CapturedEntry } from "../messages";
import { sendToServer } from "./server-client";

// Snapshots the server did not accept (server stopped, wrong token) wait here and are never lost.
const KEY = "unsentSnapshots";

async function load(): Promise<Record<string, CapturedEntry>> {
  const stored = await browser.storage.local.get(KEY);
  return (stored[KEY] as Record<string, CapturedEntry> | undefined) ?? {};
}

export async function countUnsent(): Promise<number> {
  return Object.keys(await load()).length;
}

export async function sendSnapshot(entryId: string, entry: CapturedEntry): Promise<boolean> {
  const result = await sendToServer("snapshot", entry, entry.url);
  if (result.ok) return true;
  await browser.storage.local.set({ [KEY]: { ...(await load()), [entryId]: entry } });
  return false;
}

// Tries every waiting snapshot again; returns how many are still waiting.
export async function retryUnsent(): Promise<number> {
  const waiting = await load();
  const stillWaiting: Record<string, CapturedEntry> = {};
  for (const [entryId, entry] of Object.entries(waiting)) {
    if (!(await sendToServer("snapshot", entry, entry.url)).ok) stillWaiting[entryId] = entry;
  }
  await browser.storage.local.set({ [KEY]: stillWaiting });
  return Object.keys(stillWaiting).length;
}

export function onUnsentChange(listener: () => void): void {
  browser.storage.onChanged.addListener((changes) => {
    if (KEY in changes) listener();
  });
}

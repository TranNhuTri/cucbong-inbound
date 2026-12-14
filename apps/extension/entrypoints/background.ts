import { downloadImages } from "../lib/images/image-downloader";
import type { BackgroundRequest, RequestResult } from "../lib/messages";
import { acquireSnapshotLock, releaseSnapshotLock, renewSnapshotLock } from "../lib/server/snapshot-lock-client";
import { sendSnapshot } from "../lib/server/unsent-queue";
import { SnapshotRunner, WATCHDOG_ALARM } from "../lib/snapshot/snapshot-runner";

// Wiring only: the snapshot loop lives in lib/snapshot-runner.ts (PROJECT-STRUCTURE.md §8).
export default defineBackground(() => {
  const runner = new SnapshotRunner({ renew: renewSnapshotLock, release: releaseSnapshotLock });

  // One handler per request type: a new BackgroundRequest variant fails to compile until handled here.
  const handlers: {
    [K in BackgroundRequest["type"]]: (
      req: Extract<BackgroundRequest, { type: K }>,
      tabId: number | undefined,
    ) => Promise<unknown>;
  } = {
    "snapshot-start": async (req): Promise<RequestResult> => {
      // One person at a time for the whole shop: 1688 shows a captcha when two sessions scrape together.
      const lock = await acquireSnapshotLock();
      if (!lock.ok) return lock;
      await runner.start(req.targets);
      return { ok: true };
    },
    "snapshot-resume": async () => runner.resume(),
    "snapshot-skip": async () => runner.skip(),
    "snapshot-stop": async () => runner.stop(),
    "snapshot-captured": async (req, tabId) => {
      const entryId = await runner.onCaptured(tabId, req.entry);
      // Sent as soon as it arrives; if the server is down it waits in the unsent queue.
      if (entryId) await sendSnapshot(entryId, req.entry);
    },
    "captcha-detected": async (_req, tabId) => runner.onCaptcha(tabId),
    "job-tab-check": (_req, tabId) => runner.isJobTab(tabId),
    "images-download": async (req) => downloadImages(req.entryId, req.scope),
  };

  browser.runtime.onMessage.addListener((req: BackgroundRequest, sender, sendResponse) => {
    const handle = handlers[req.type] as (r: BackgroundRequest, tabId: number | undefined) => Promise<unknown>;
    handle(req, sender.tab?.id).then(sendResponse, () => sendResponse(null));
    return true; // answer asynchronously
  });

  browser.tabs.onRemoved.addListener((tabId) => void runner.onTabRemoved(tabId));
  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === WATCHDOG_ALARM) void runner.tick();
  });

  void runner.tick(); // the worker may have been killed mid-run: pick up where the stored state says
});

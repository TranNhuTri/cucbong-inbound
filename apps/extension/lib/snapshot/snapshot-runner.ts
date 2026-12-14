import type { CapturedEntry } from "../messages";
import {
  activate,
  activeItem,
  completeActive,
  dueAction,
  isBusy,
  nextPending,
  pauseForUser,
  progress,
  rearm,
  startQueue,
  stopQueue,
  type PauseReason,
  type QueueState,
} from "./snapshot-queue";
import { jitterDelayMs, SNAPSHOT_CONFIG } from "./snapshot-config";
import { loadState, saveResult, saveState } from "./snapshot-storage";
import { snapshotUrl, type SnapshotTarget } from "./snapshot-targets";

export const WATCHDOG_ALARM = "snapshot-watchdog";

/** The shop-wide snapshot lock, as the loop needs it (the server client implements it). */
export interface SnapshotLockPort {
  /** "lost": someone else has the lock or the token stopped working, so the loop must stop. */
  renew(): Promise<"ok" | "lost" | "unreachable">;
  release(): Promise<void>;
}

/**
 * Drives the loop: one real tab at a time, random pause between tabs, pause for the user on
 * captcha. It only opens the snapshot pages a person could open and observes what the page
 * itself loads; it never calls 1688 APIs (SECURITY.md). Every step reads the state from
 * storage and writes it back, so a killed service worker loses nothing.
 */
export class SnapshotRunner {
  private chain: Promise<unknown> = Promise.resolve();
  private wakeTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly lock: SnapshotLockPort) {}

  /** Steps never overlap: each one reads, changes and saves the state as a unit. */
  private serial<T>(step: () => Promise<T>): Promise<T> {
    const result = this.chain.then(step);
    this.chain = result.catch(() => {});
    return result;
  }

  start(targets: SnapshotTarget[]): Promise<void> {
    return this.serial(async () => {
      if (isBusy(await loadState())) return;
      await this.commit(startQueue(targets, Date.now()));
    });
  }

  /** Re-checks the clock; called by timers, the watchdog alarm and when the worker wakes up. */
  tick(): Promise<void> {
    return this.serial(async () => {
      const state = await loadState();
      const action = dueAction(state, Date.now());
      if (action === "open-next") await this.openNext(state);
      else if (action === "timeout") await this.pause(state, "timeout");
      else await this.commit(state);
    });
  }

  /** User pressed Continue after solving (or failing) the captcha: retry the same item in a fresh tab. */
  resume(): Promise<void> {
    return this.serial(async () => {
      const state = await loadState();
      const item = activeItem(state);
      if (state.run !== "waiting-user" || !item) return;
      await this.closeTab(state.tabId);
      const tabId = await this.openTab(item.entryId);
      await this.commit(rearm(state, tabId, Date.now() + SNAPSHOT_CONFIG.captureTimeoutMs));
    });
  }

  skip(): Promise<void> {
    return this.serial(async () => {
      const state = await loadState();
      if (!isBusy(state) || !activeItem(state)) return;
      await this.closeTab(state.tabId);
      await this.commit(completeActive(state, "failed", Date.now() + jitterDelayMs()));
    });
  }

  stop(): Promise<void> {
    return this.serial(async () => {
      const state = await loadState();
      if (!isBusy(state)) return;
      await this.closeTab(state.tabId);
      await this.commit(stopQueue(state));
    });
  }

  /**
   * A snapshot tab captured its `view` response. Also accepted while waiting: the user solved the captcha.
   * Returns the entry id when the response belonged to the running job (the caller then sends it to the server).
   */
  onCaptured(tabId: number | undefined, entry: CapturedEntry): Promise<string | null> {
    return this.serial(async () => {
      const state = await loadState();
      const item = activeItem(state);
      if (!item || !isBusy(state) || state.tabId !== tabId) return null;
      await saveResult(item.entryId, entry);
      await this.closeTab(tabId ?? null);
      await this.commit(completeActive(state, "done", Date.now() + jitterDelayMs()));
      return item.entryId;
    });
  }

  onCaptcha(tabId: number | undefined): Promise<void> {
    return this.serial(async () => {
      const state = await loadState();
      if (state.tabId === tabId) await this.pause(state, "captcha");
    });
  }

  onTabRemoved(tabId: number): Promise<void> {
    return this.serial(async () => {
      const state = await loadState();
      if (state.run === "running" && state.tabId === tabId) await this.pause(state, "tab-closed", false);
    });
  }

  async isJobTab(tabId: number | undefined): Promise<boolean> {
    const state = await loadState();
    return isBusy(state) && state.tabId === tabId;
  }

  private async openNext(state: QueueState): Promise<void> {
    const item = nextPending(state);
    if (!item) return;
    const tabId = await this.openTab(item.entryId);
    await this.commit(activate(state, tabId, Date.now() + SNAPSHOT_CONFIG.captureTimeoutMs));
  }

  private async pause(state: QueueState, reason: PauseReason, focus = true): Promise<void> {
    if (focus) await this.focusTab(state.tabId);
    await this.commit(pauseForUser(state, reason));
  }

  /** Saves, keeps the shop lock in step, then arms the next wake-up and updates the toolbar badge. */
  private async commit(state: QueueState): Promise<void> {
    const wasBusy = isBusy(await loadState());
    await saveState(state);
    // The lock is kept alive while the loop runs and given back as soon as it is over.
    if (state.run === "running") void this.lock.renew().then((result) => result === "lost" && void this.stop());
    else if (wasBusy && !isBusy(state)) void this.lock.release();
    this.scheduleWake(state);
    await this.showBadge(state);
  }

  private scheduleWake(state: QueueState): void {
    if (state.run === "running") {
      // setTimeout for precision; the alarm is the fallback if the worker was killed meanwhile.
      const at = state.deadline ?? state.nextAt ?? Date.now();
      clearTimeout(this.wakeTimer);
      this.wakeTimer = setTimeout(() => void this.tick(), Math.max(0, at - Date.now()));
      void browser.alarms.create(WATCHDOG_ALARM, { periodInMinutes: 0.5 });
    } else {
      clearTimeout(this.wakeTimer);
      void browser.alarms.clear(WATCHDOG_ALARM);
    }
  }

  private async showBadge(state: QueueState): Promise<void> {
    const { done, failed, total } = progress(state);
    const text =
      state.run === "waiting-user" ? "!" : state.run === "running" ? `${done + failed}/${total}` : "";
    await browser.action.setBadgeText({ text });
  }

  private async openTab(entryId: string): Promise<number> {
    const tab = await browser.tabs.create({ url: snapshotUrl(entryId), active: false });
    if (tab.id == null) throw new Error("Could not open the snapshot tab");
    return tab.id;
  }

  private async closeTab(tabId: number | null): Promise<void> {
    if (tabId == null) return;
    await browser.tabs.remove(tabId).catch(() => {}); // already closed by the user
  }

  /** Brings the tab to the front so the user can drag the slider. */
  private async focusTab(tabId: number | null): Promise<void> {
    if (tabId == null) return;
    try {
      const tab = await browser.tabs.update(tabId, { active: true });
      if (tab?.windowId != null) await browser.windows.update(tab.windowId, { focused: true });
    } catch {
      /* tab is gone: the state still moves to waiting-user */
    }
  }
}

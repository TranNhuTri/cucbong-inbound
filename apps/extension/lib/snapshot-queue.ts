import type { SnapshotTarget } from "./snapshot-targets";

// Pure state machine of the snapshot loop. No browser APIs, no clock, no randomness:
// the runner passes timestamps in, so every step is deterministic and the whole state
// can be saved to chrome.storage and restored after the service worker is killed.

export type ItemStatus = "pending" | "active" | "done" | "failed";
export interface SnapshotItem extends SnapshotTarget {
  status: ItemStatus;
}

export type RunStatus = "idle" | "running" | "waiting-user" | "finished" | "stopped";
export type PauseReason = "captcha" | "timeout" | "tab-closed";

export interface QueueState {
  run: RunStatus;
  items: SnapshotItem[];
  /** Tab of the active item. */
  tabId: number | null;
  /** Epoch ms: the active item must be captured before this, else we ask the user. */
  deadline: number | null;
  /** Epoch ms: when the next tab may open. */
  nextAt: number | null;
  /** Why we are waiting for the user. */
  reason: PauseReason | null;
}

export const IDLE_STATE: QueueState = {
  run: "idle",
  items: [],
  tabId: null,
  deadline: null,
  nextAt: null,
  reason: null,
};

export type DueAction = "open-next" | "timeout" | "none";

export function startQueue(targets: SnapshotTarget[], now: number): QueueState {
  if (targets.length === 0) return IDLE_STATE;
  return {
    ...IDLE_STATE,
    run: "running",
    items: targets.map((t) => ({ ...t, status: "pending" })),
    nextAt: now,
  };
}

export function isBusy(state: QueueState): boolean {
  return state.run === "running" || state.run === "waiting-user";
}

export function activeItem(state: QueueState): SnapshotItem | undefined {
  return state.items.find((i) => i.status === "active");
}

export function nextPending(state: QueueState): SnapshotItem | undefined {
  return state.items.find((i) => i.status === "pending");
}

export function dueAction(state: QueueState, now: number): DueAction {
  if (state.run !== "running") return "none";
  if (activeItem(state)) return state.deadline !== null && now >= state.deadline ? "timeout" : "none";
  return nextPending(state) && state.nextAt !== null && now >= state.nextAt ? "open-next" : "none";
}

/** The next pending item became active in `tabId`. */
export function activate(state: QueueState, tabId: number, deadline: number): QueueState {
  const next = nextPending(state);
  if (!next) return state;
  return {
    ...state,
    items: state.items.map((i) => (i === next ? { ...i, status: "active" } : i)),
    tabId,
    deadline,
    nextAt: null,
    reason: null,
  };
}

/** Active item captured (`done`) or given up (`failed`). Finishes the run when nothing is left. */
export function completeActive(state: QueueState, status: "done" | "failed", nextAt: number): QueueState {
  const items = state.items.map((i) => (i.status === "active" ? { ...i, status } : i));
  const more = items.some((i) => i.status === "pending");
  return {
    ...state,
    run: more ? "running" : "finished",
    items,
    tabId: null,
    deadline: null,
    nextAt: more ? nextAt : null,
    reason: null,
  };
}

export function pauseForUser(state: QueueState, reason: PauseReason): QueueState {
  return state.run === "running" ? { ...state, run: "waiting-user", deadline: null, reason } : state;
}

/** User pressed Continue: the active item gets a fresh tab and a fresh deadline. */
export function rearm(state: QueueState, tabId: number, deadline: number): QueueState {
  return { ...state, run: "running", tabId, deadline, reason: null };
}

/** Stop keeps finished work; an interrupted active item goes back to pending. */
export function stopQueue(state: QueueState): QueueState {
  return {
    ...state,
    run: "stopped",
    items: state.items.map((i) => (i.status === "active" ? { ...i, status: "pending" } : i)),
    tabId: null,
    deadline: null,
    nextAt: null,
    reason: null,
  };
}

export function progress(state: QueueState): { done: number; failed: number; total: number } {
  const count = (s: ItemStatus) => state.items.filter((i) => i.status === s).length;
  return { done: count("done"), failed: count("failed"), total: state.items.length };
}

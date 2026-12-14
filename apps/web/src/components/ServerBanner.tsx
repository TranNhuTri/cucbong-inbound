import { useSyncExternalStore } from "react";
import { isServerSlow, subscribeServerStatus } from "../api/server-status";
import { strings } from "../strings";

// The hosted server sleeps when idle; while it wakes up, say so instead of showing a blank page.
export function ServerBanner() {
  const slow = useSyncExternalStore(subscribeServerStatus, isServerSlow);
  return slow ? <p className="rounded-lg bg-brand-soft px-4 py-2.5 text-sm font-medium">{strings.serverStarting}</p> : null;
}

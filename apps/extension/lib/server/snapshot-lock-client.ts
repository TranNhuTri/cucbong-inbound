import { apiErrorSchema } from "@cucbong/core";
import { apiRequest, UNAUTHORIZED_TEXT, UNREACHABLE_TEXT } from "./api-request";

export type LockResult = { ok: true } | { ok: false; message: string };

// One lock for the whole shop: two people running the snapshot loop at once would hit 1688's captcha.
// Taking it again while you hold it just renews it.
export async function acquireSnapshotLock(): Promise<LockResult> {
  const response = await apiRequest("/api/snapshot-lock", { method: "POST" });
  if (response === null) return { ok: false, message: UNREACHABLE_TEXT };
  if (response.ok) return { ok: true };
  if (response.status === 401) return { ok: false, message: UNAUTHORIZED_TEXT };
  const error = apiErrorSchema.safeParse(await response.json().catch(() => null));
  return { ok: false, message: error.success ? error.data.message : `Máy chủ không cho lấy snapshot (${response.status}).` };
}

/** "lost" when someone else holds the lock or the token stopped working: the loop must stop. */
export async function renewSnapshotLock(): Promise<"ok" | "lost" | "unreachable"> {
  const response = await apiRequest("/api/snapshot-lock", { method: "POST" });
  if (response === null) return "unreachable"; // the lock frees itself in 10 minutes anyway
  if (response.ok) return "ok";
  return response.status === 409 || response.status === 401 ? "lost" : "unreachable";
}

export async function releaseSnapshotLock(): Promise<void> {
  await apiRequest("/api/snapshot-lock", { method: "DELETE" });
}

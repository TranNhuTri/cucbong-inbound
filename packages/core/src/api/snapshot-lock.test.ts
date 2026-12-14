import { describe, expect, it } from "vitest";
import { snapshotLockSchema } from "./snapshot-lock";

describe("snapshotLockSchema", () => {
  it("accepts a free lock", () => {
    expect(snapshotLockSchema.parse({ held: false })).toEqual({ held: false });
  });

  it("accepts a held lock with owner and expiry", () => {
    const lock = { held: true, isMine: false, owner: { userId: "u1", displayName: "Linh" }, acquiredAt: "2026-12-14T08:00:00Z", expiresAt: "2026-12-14T08:30:00Z" };
    expect(snapshotLockSchema.parse(lock)).toEqual(lock);
  });

  it("rejects a held lock without an owner or expiry", () => {
    expect(snapshotLockSchema.safeParse({ held: true, isMine: true }).success).toBe(false);
  });
});

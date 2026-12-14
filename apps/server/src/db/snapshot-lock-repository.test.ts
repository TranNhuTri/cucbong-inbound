import { beforeEach, describe, expect, it } from "vitest";
import { createAccountRepository } from "./account-repository";
import { openDatabase } from "./database";
import { createSnapshotLockRepository, type SnapshotLockRepository } from "./snapshot-lock-repository";

const t0 = new Date("2026-12-14T08:00:00Z");
const minutes = (n: number) => new Date(t0.getTime() + n * 60_000);
const TTL = 30 * 60_000;

let lock: SnapshotLockRepository;
let linh: string;
let mai: string;
beforeEach(async () => {
  const db = await openDatabase(":memory:");
  const accounts = createAccountRepository(db);
  lock = createSnapshotLockRepository(db);
  linh = (await accounts.createUser({ email: "linh@example.com", displayName: "Linh", role: "staff" }))!.id;
  mai = (await accounts.createUser({ email: "mai@example.com", displayName: "Mai", role: "staff" }))!.id;
});

describe("snapshot lock", () => {
  it("is free at the start", async () => {
    expect(await lock.get(linh, t0)).toEqual({ held: false });
  });

  it("is held by the first person who takes it, and shown as theirs only to them", async () => {
    expect(await lock.acquire(linh, t0, TTL)).toBe(true);
    expect(await lock.get(linh, minutes(1))).toEqual({
      held: true,
      isMine: true,
      owner: { userId: linh, displayName: "Linh" },
      acquiredAt: "2026-12-14T08:00:00Z",
      expiresAt: "2026-12-14T08:30:00Z",
    });
    expect(await lock.get(mai, minutes(1))).toMatchObject({ held: true, isMine: false });
  });

  it("refuses a second person while it is held", async () => {
    await lock.acquire(linh, t0, TTL);
    expect(await lock.acquire(mai, minutes(10), TTL)).toBe(false);
    expect(await lock.get(mai, minutes(10))).toMatchObject({ owner: { displayName: "Linh" } });
  });

  it("lets the owner renew it", async () => {
    await lock.acquire(linh, t0, TTL);
    expect(await lock.acquire(linh, minutes(20), TTL)).toBe(true);
    expect(await lock.get(linh, minutes(40))).toMatchObject({ held: true, expiresAt: "2026-12-14T08:50:00Z" });
  });

  it("is free again after it expires, even if nobody released it", async () => {
    await lock.acquire(linh, t0, TTL);
    expect(await lock.get(mai, minutes(31))).toEqual({ held: false });
    expect(await lock.acquire(mai, minutes(31), TTL)).toBe(true);
    expect(await lock.get(mai, minutes(32))).toMatchObject({ isMine: true });
  });

  it("is released by its owner but not by someone else", async () => {
    await lock.acquire(linh, t0, TTL);
    expect(await lock.release(mai)).toBe(false);
    expect(await lock.get(linh, minutes(1))).toMatchObject({ held: true });
    expect(await lock.release(linh)).toBe(true);
    expect(await lock.get(linh, minutes(1))).toEqual({ held: false });
  });

  it("is cleared by the manager with forceRelease", async () => {
    await lock.acquire(linh, t0, TTL);
    await lock.forceRelease();
    expect(await lock.acquire(mai, minutes(1), TTL)).toBe(true);
  });
});

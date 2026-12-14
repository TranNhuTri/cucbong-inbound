import type { SnapshotLock } from "@cucbong/core";
import { eq, gt, sql } from "drizzle-orm";
import type { Database } from "./database";
import { snapshotLock, users } from "./schema";

// One shop-wide lock for the snapshot loop. It expires on its own, so a closed browser does not block everyone.
export function createSnapshotLockRepository(db: Database) {
  return {
    // Takes the lock when it is free or expired, or renews it when the caller already owns it.
    async acquire(userId: string, now: Date, ttlMs: number): Promise<boolean> {
      const nowIso = now.toISOString();
      const expiresAt = new Date(now.getTime() + ttlMs).toISOString();
      const rows = await db
        .insert(snapshotLock)
        .values({ id: 1, userId, acquiredAt: nowIso, expiresAt })
        .onConflictDoUpdate({
          target: snapshotLock.id,
          set: { userId, acquiredAt: nowIso, expiresAt },
          setWhere: sql`${snapshotLock.expiresAt} <= ${nowIso}::timestamptz or ${snapshotLock.userId} = ${userId}`,
        })
        .returning({ id: snapshotLock.id });
      return rows.length > 0;
    },

    // An expired lock counts as free. `isMine` tells the caller whether it may continue the loop.
    async get(viewerId: string, now: Date): Promise<SnapshotLock> {
      const [row] = await db
        .select({ userId: snapshotLock.userId, displayName: users.displayName, acquiredAt: snapshotLock.acquiredAt, expiresAt: snapshotLock.expiresAt })
        .from(snapshotLock)
        .innerJoin(users, eq(users.id, snapshotLock.userId))
        .where(gt(snapshotLock.expiresAt, now.toISOString()));
      if (!row) return { held: false };
      return {
        held: true,
        isMine: row.userId === viewerId,
        owner: { userId: row.userId, displayName: row.displayName },
        acquiredAt: row.acquiredAt,
        expiresAt: row.expiresAt,
      };
    },

    // The owner lets go. Returns false when the caller did not hold the lock.
    async release(userId: string): Promise<boolean> {
      const rows = await db.delete(snapshotLock).where(eq(snapshotLock.userId, userId)).returning({ id: snapshotLock.id });
      return rows.length > 0;
    },

    // The manager clears a stuck lock.
    async forceRelease(): Promise<void> {
      await db.delete(snapshotLock);
    },
  };
}

export type SnapshotLockRepository = ReturnType<typeof createSnapshotLockRepository>;

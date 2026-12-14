import { z } from "zod";

// One shop-wide lock: the snapshot loop uses the shared 1688 session, so only one person runs it at a time.
// It expires on its own so a closed browser does not block everyone.
export const snapshotLockSchema = z.discriminatedUnion("held", [
  z.object({ held: z.literal(false) }),
  z.object({
    held: z.literal(true),
    // True when the caller owns the lock (the extension may continue).
    isMine: z.boolean(),
    owner: z.object({ userId: z.string().min(1), displayName: z.string().min(1) }),
    acquiredAt: z.iso.datetime(),
    expiresAt: z.iso.datetime(),
  }),
]);

export type SnapshotLock = z.infer<typeof snapshotLockSchema>;

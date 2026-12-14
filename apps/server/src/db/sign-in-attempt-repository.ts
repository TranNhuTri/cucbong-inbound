import { and, count, eq, gt, lt } from "drizzle-orm";
import type { Database } from "./database";
import { signInAttempts } from "./schema";

// Failed sign-ins for the rate limit. They live in the database so a server restart does not reset them.
// `key` is a hash of the email or the IP; the limits themselves are decided by the caller.
export function createSignInAttemptRepository(db: Database) {
  return {
    async recordFailure(key: string, now: Date): Promise<void> {
      await db.insert(signInAttempts).values({ key, attemptedAt: now.toISOString() });
    },

    async countFailuresSince(key: string, since: Date): Promise<number> {
      const [row] = await db
        .select({ total: count() })
        .from(signInAttempts)
        .where(and(eq(signInAttempts.key, key), gt(signInAttempts.attemptedAt, since.toISOString())));
      return row?.total ?? 0;
    },

    // After a successful sign-in.
    async clear(key: string): Promise<void> {
      await db.delete(signInAttempts).where(eq(signInAttempts.key, key));
    },

    async deleteOlderThan(before: Date): Promise<void> {
      await db.delete(signInAttempts).where(lt(signInAttempts.attemptedAt, before.toISOString()));
    },
  };
}

export type SignInAttemptRepository = ReturnType<typeof createSignInAttemptRepository>;

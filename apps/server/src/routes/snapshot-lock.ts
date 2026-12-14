import { snapshotLockSchema } from "@cucbong/core";
import { Hono } from "hono";
import type { AppContext } from "../app";
import { authenticate, requireManager, type AuthEnv } from "../middleware/auth";
import { apiError } from "../middleware/errors";

// The extension renews the lock after each product; if it stops, the lock frees itself after this long.
const LOCK_TTL_MS = 10 * 60_000;

export function snapshotLockRoutes({ accounts, lock, now }: AppContext) {
  const either = authenticate({ accounts, now }, ["session", "token"]);

  return new Hono<AuthEnv>()
    .get("/snapshot-lock", either, async (c) => c.json(snapshotLockSchema.parse(await lock.get(c.get("user").id, now()))))
    // Takes the lock, or renews it for the person who already has it.
    .post("/snapshot-lock", either, async (c) => {
      const user = c.get("user");
      if (await lock.acquire(user.id, now(), LOCK_TTL_MS)) return c.json(snapshotLockSchema.parse(await lock.get(user.id, now())));
      const current = await lock.get(user.id, now());
      const owner = current.held ? current.owner.displayName : "Người khác";
      return apiError(c, 409, "lock_held", `${owner} đang chạy lấy snapshot, hãy đợi họ xong`);
    })
    .delete("/snapshot-lock", either, async (c) => c.json({ released: await lock.release(c.get("user").id) }))
    // The manager clears a lock nobody can release (for example a closed laptop).
    .delete("/snapshot-lock/force", either, requireManager, async (c) => {
      await lock.forceRelease();
      return c.json({ ok: true });
    });
}

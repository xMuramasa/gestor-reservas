import type { Db, Tx } from "./db.ts";
import { AppError } from "./errors.ts";

/**
 * Runs `work` while holding a row lock on the resource, so every change to one item's schedule happens one at a time.
 *
 * The exclusion constraint alone already prevents double bookings, but not well: simultaneous inserts can deadlock
 * while checking it, and Postgres needs a second to break each deadlock. The lock removes that, and covers what the
 * constraint cannot express: "no bookings while maintenance is pending release", displacing bookings and inserting
 * maintenance as one step, and answering repeated idempotent requests with the first result.
 *
 * NO KEY UPDATE still excludes other holders of this lock, but lets foreign key checks through (the log).
 *
 * `now` is read after the lock is granted. Postgres' now() would return the start of the transaction, which may be
 * seconds old for a request that waited.
 */
export function withResourceLock<T>(
  db: Db,
  resourceId: string,
  work: (tx: Tx, now: Date) => Promise<T>,
): Promise<T> {
  return db.$transaction(
    async (tx) => {
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM resource WHERE id = ${resourceId}::uuid FOR NO KEY UPDATE`;
      if (locked.length === 0) throw new AppError(404, "NOT_FOUND");
      const [clock] = await tx.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp()::timestamptz(3) AS now`;
      if (!clock) throw new Error("clock_timestamp() returned no row");
      return work(tx, clock.now);
    },
    // Prisma's default is 5 s, which expired requests that had to queue for the lock.
    { maxWait: 10_000, timeout: 15_000 },
  );
}

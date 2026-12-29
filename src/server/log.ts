import type { RejectionCode } from "@shared/errors.ts";
import type { TimeRange, Viewer } from "@shared/rules.ts";
import type { LogQuery } from "@shared/schemas.ts";
import type { Db, Tx } from "./db.ts";
import type { LogAction } from "./generated/client.ts";

const PAGE_SIZE = 100;

interface LoggedReservation extends TimeRange {
  id: string;
  resourceId: string;
}

/**
 * Runs inside the transaction that makes the change, so neither exists without the other. The entry keeps its own copy
 * of the range, because later changes to the reservation must not rewrite what happened.
 */
export async function recordReservation(
  tx: Tx,
  action: Exclude<LogAction, "USER_CREATED" | "RESOURCE_CREATED" | "RESERVATION_REJECTED">,
  actor: Viewer,
  { id, resourceId, startsAt, endsAt }: LoggedReservation,
  detail?: string | null,
): Promise<void> {
  await tx.logEntry.create({
    data: {
      action,
      actorId: actor.id,
      resourceId,
      reservationId: id,
      startsAt,
      endsAt,
      detail: detail || null,
    },
  });
}

export interface Attempt {
  resourceId: string;
  /** Only when it tried to extend an existing one. */
  reservationId?: string;
  /** null means "from now". */
  startsAt: Date | null;
  endsAt: Date;
}

/** Takes the database and not a transaction: the one that was refused has been rolled back. */
export async function recordRejection(db: Db, actor: Viewer, attempt: Attempt, code: RejectionCode) {
  await db.logEntry.create({
    data: { ...attempt, action: "RESERVATION_REJECTED", actorId: actor.id, detail: code },
  });
}

/** Newest first. `nextBefore` asks for the following page, and is null on the last one. */
export async function loadLog(db: Db, { filter, before }: LogQuery) {
  const entries = await db.logEntry.findMany({
    where: {
      ...(filter === "rejected" ? { action: "RESERVATION_REJECTED" } : {}),
      ...(filter === "actions" ? { action: { not: "RESERVATION_REJECTED" } } : {}),
      // Ids are UUIDv7, so ordering by id is ordering by time.
      ...(before ? { id: { lt: before } } : {}),
    },
    orderBy: { id: "desc" },
    take: PAGE_SIZE,
    include: {
      actor: { select: { username: true } },
      resource: { select: { name: true, metadata: true } },
      reservation: { select: { kind: true } },
    },
  });
  return { entries, nextBefore: entries.length === PAGE_SIZE ? entries.at(-1)?.id : null };
}

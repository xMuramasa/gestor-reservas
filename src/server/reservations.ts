import { createHash } from "node:crypto";
import { isRejection } from "@shared/errors.ts";
import {
  allowedActions,
  displacementOf,
  type Kind,
  mayDisplace,
  phaseOf,
  type ReservationAction,
  resolveStart,
  type TimeRange,
  type Viewer,
} from "@shared/rules.ts";
import type { CreateReservation, ExtendInput } from "@shared/schemas.ts";
import type { Db, Tx } from "./db.ts";
import { isOverlapViolation, isUniqueViolation } from "./db-errors.ts";
import { AppError } from "./errors.ts";
import { withResourceLock } from "./lock.ts";
import { type Attempt, recordRejection, recordReservation } from "./log.ts";
import {
  overlapping,
  pendingRelease,
  type ReservationView,
  reservationSelect,
} from "./reservation-queries.ts";

/** Same request, same hash: leaving a field out or empty, or listing the same reservations in another order, is equal. */
function hashRequest(input: CreateReservation): string {
  const { reason = "", displace = [] } = input;
  return createHash("sha256")
    .update(JSON.stringify({ ...input, reason, displace: displace.toSorted() }))
    .digest("hex");
}

/** The reservation this key already created, if the request is a repeat. */
async function findPrevious(tx: Tx, actor: Viewer, idempotencyKey: string, requestHash: string) {
  const previous = await tx.reservation.findUnique({
    where: { userId_idempotencyKey: { userId: actor.id, idempotencyKey } },
    select: { ...reservationSelect, requestHash: true },
  });
  if (!previous) return null;
  const { requestHash: previousHash, ...reservation } = previous;
  if (previousHash !== requestHash) throw new AppError("IDEMPOTENCY_KEY_REUSED");
  return reservation;
}

function resolveRange({ startsAt: requested, endsAt }: CreateReservation, now: Date): TimeRange {
  const startsAt = resolveStart(requested, now);
  if (!startsAt) throw new AppError("START_IN_PAST");
  if (endsAt <= startsAt) throw new AppError("END_NOT_AFTER_START");
  return { startsAt, endsAt };
}

async function requireReleased(tx: Tx, resourceId: string, now: Date): Promise<void> {
  const pending = await tx.reservation.findFirst({
    where: { resourceId, ...pendingRelease(now) },
    select: { id: true },
  });
  if (pending) throw new AppError("PENDING_RELEASE");
}

interface Claim {
  resourceId: string;
  range: TimeRange;
  kind: Kind;
  /** The reservations the admin was shown and agreed to displace. */
  agreed: readonly string[] | undefined;
  reason: string | undefined;
  /** The maintenance being extended, which does not get in its own way. */
  extending?: string;
}

/**
 * Makes sure the range is free. An admin scheduling maintenance may displace usage, but only reservations they were
 * shown: anything booked after they opened the dialog sends them back to confirm the new list. A booking that is gone
 * by then does not, because what remains is part of what they agreed to.
 */
async function clearRange(tx: Tx, actor: Viewer, claim: Claim, now: Date): Promise<void> {
  const { resourceId, range, kind, agreed = [], reason, extending } = claim;
  const conflicts = await tx.reservation.findMany({
    where: { resourceId, ...overlapping(range), ...(extending ? { id: { not: extending } } : {}) },
    select: reservationSelect,
    orderBy: { startsAt: "asc" },
  });
  if (conflicts.length === 0) return;

  if (kind !== "MAINTENANCE" || !mayDisplace(actor, conflicts)) throw new AppError("OVERLAP", { conflicts });
  if (!conflicts.every((conflict) => agreed.includes(conflict.id))) {
    throw new AppError("DISPLACEMENT_REQUIRED", { conflicts });
  }
  if (!reason) throw new AppError("REASON_REQUIRED");

  for (const conflict of conflicts) {
    const isShortened = displacementOf(conflict, range.startsAt, now) === "SHORTEN";
    await tx.reservation.update({
      where: { id: conflict.id },
      data: { closeReason: reason, ...(isShortened ? { endsAt: range.startsAt } : { status: "CANCELLED" }) },
    });
    await recordReservation(tx, "RESERVATION_DISPLACED", actor, conflict, reason);
  }
}

/**
 * Everything that changes the schedule of an item. Each operation holds the item's lock from the first check to the last
 * write, and logs what it did in the same transaction.
 */
export function createReservations(db: Db) {
  /** Logs the attempt when somebody else had the item. Mistakes in the request itself are not logged. */
  async function recordingRejection<T>(actor: Viewer, attempt: Attempt, work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      const failure = isOverlapViolation(error) ? new AppError("OVERLAP", { conflicts: [] }) : error;
      if (failure instanceof AppError && isRejection(failure.code)) {
        await recordRejection(db, actor, attempt, failure.code);
      }
      throw failure;
    }
  }

  async function create(
    actor: Viewer,
    input: CreateReservation,
    idempotencyKey: string,
  ): Promise<{ reservation: ReservationView; replayed: boolean }> {
    const { resourceId, kind, startsAt, endsAt, reason, displace } = input;
    const requestHash = hashRequest(input);
    const booking = recordingRejection(actor, { resourceId, startsAt, endsAt }, () =>
      withResourceLock(db, resourceId, async (tx, now) => {
        const previous = await findPrevious(tx, actor, idempotencyKey, requestHash);
        if (previous) return { reservation: previous, replayed: true };

        const range = resolveRange(input, now);
        await requireReleased(tx, resourceId, now);
        await clearRange(tx, actor, { resourceId, range, kind, agreed: displace, reason }, now);
        const reservation = await tx.reservation.create({
          data: {
            ...range,
            resourceId,
            userId: actor.id,
            kind,
            reason: reason || null,
            idempotencyKey,
            requestHash,
          },
          select: reservationSelect,
        });
        await recordReservation(tx, "RESERVATION_CREATED", actor, reservation, reason);
        return { reservation, replayed: false };
      }),
    );
    return booking.catch((error) => {
      // The same key used at the same moment on two different items: each holds its own lock, the index decides.
      throw isUniqueViolation(error) ? new AppError("IDEMPOTENCY_KEY_REUSED") : error;
    });
  }

  async function resourceOf(id: string): Promise<string> {
    const target = await db.reservation.findUnique({ where: { id }, select: { resourceId: true } });
    if (!target) throw new AppError("NOT_FOUND");
    return target.resourceId;
  }

  /** Loads a reservation under its item's lock and checks that this person may do this right now. */
  async function act<T>(
    actor: Viewer,
    id: string,
    action: ReservationAction,
    work: (tx: Tx, reservation: ReservationView, now: Date) => Promise<T>,
  ): Promise<T> {
    return withResourceLock(db, await resourceOf(id), async (tx, now) => {
      const reservation = await tx.reservation.findUniqueOrThrow({
        where: { id },
        select: reservationSelect,
      });
      if (!allowedActions(reservation, actor, now).includes(action)) {
        // Something an admin could do right now is a permission problem. Otherwise it is the wrong moment.
        const possible = allowedActions(reservation, { ...actor, role: "ADMIN" }, now).includes(action);
        throw possible
          ? new AppError("FORBIDDEN")
          : new AppError("ACTION_NOT_ALLOWED", { phase: phaseOf(reservation, now) });
      }
      return work(tx, reservation, now);
    });
  }

  const cancel = (actor: Viewer, id: string, reason: string | undefined) =>
    act(actor, id, "cancel", async (tx, reservation) => {
      if (reservation.userId !== actor.id && !reason) throw new AppError("REASON_REQUIRED");
      await recordReservation(tx, "RESERVATION_CANCELLED", actor, reservation, reason);
      return tx.reservation.update({
        where: { id },
        data: { status: "CANCELLED", closeReason: reason || null },
        select: reservationSelect,
      });
    });

  const finish = (actor: Viewer, id: string) =>
    act(actor, id, "finish", async (tx, reservation, now) => {
      // The range may not be empty, even if someone finishes in the same millisecond they started.
      const endsAt = new Date(Math.max(now.getTime(), reservation.startsAt.getTime() + 1));
      await recordReservation(tx, "RESERVATION_FINISHED", actor, { ...reservation, endsAt });
      return tx.reservation.update({
        where: { id },
        data: { endsAt, ...(reservation.kind === "MAINTENANCE" ? { releasedAt: now } : {}) },
        select: reservationSelect,
      });
    });

  async function extend(actor: Viewer, id: string, { endsAt, reason, displace }: ExtendInput) {
    const attempt = { resourceId: await resourceOf(id), reservationId: id, startsAt: null, endsAt };
    return recordingRejection(actor, attempt, () =>
      act(actor, id, "extend", async (tx, reservation, now) => {
        const { resourceId, kind } = reservation;
        if (endsAt <= reservation.endsAt || endsAt <= now) throw new AppError("END_NOT_AFTER_START");
        const range = { startsAt: reservation.endsAt, endsAt };
        await clearRange(
          tx,
          actor,
          { resourceId, range, kind, agreed: displace, reason, extending: id },
          now,
        );
        await recordReservation(tx, "MAINTENANCE_EXTENDED", actor, { ...reservation, endsAt }, reason);
        return tx.reservation.update({ where: { id }, data: { endsAt }, select: reservationSelect });
      }),
    );
  }

  const release = (actor: Viewer, id: string) =>
    act(actor, id, "release", async (tx, reservation, now) => {
      await recordReservation(tx, "MAINTENANCE_RELEASED", actor, reservation);
      return tx.reservation.update({
        where: { id },
        data: { releasedAt: now },
        select: reservationSelect,
      });
    });

  // `satisfies` makes a new action in the shared rules fail to compile until it exists here.
  const actions = { cancel, finish, extend, release } satisfies Record<ReservationAction, unknown>;
  return { create, ...actions };
}

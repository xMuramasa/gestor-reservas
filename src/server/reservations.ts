import { createHash } from "node:crypto";
import { allowedActions, phaseOf, type ReservationAction, resolveStart } from "@shared/rules.ts";
import type { CreateReservation, ExtendInput } from "@shared/schemas.ts";
import type { Viewer } from "./auth.ts";
import type { Db, Tx } from "./db.ts";
import { AppError, isOverlapViolation, isUniqueViolation } from "./errors.ts";
import type { Prisma } from "./generated/client.ts";
import { withResourceLock } from "./lock.ts";

export const reservationSelect = {
  id: true,
  resourceId: true,
  userId: true,
  kind: true,
  status: true,
  startsAt: true,
  endsAt: true,
  reason: true,
  releasedAt: true,
  user: { select: { username: true } },
} satisfies Prisma.ReservationSelect;

export type ReservationView = Prisma.ReservationGetPayload<{ select: typeof reservationSelect }>;

interface Range {
  startsAt: Date;
  endsAt: Date;
}

/** Order-independent, so the same request always hashes the same. */
function hashRequest(input: CreateReservation): string {
  const { resourceId, kind, startsAt, endsAt, reason, displace } = input;
  const parts = [resourceId, kind, startsAt?.toISOString() ?? "now", endsAt.toISOString(), reason ?? ""];
  return createHash("sha256")
    .update(JSON.stringify([...parts, [...(displace ?? [])].sort()]))
    .digest("hex");
}

/**
 * Makes sure `range` is free. An admin scheduling maintenance may displace usage, but only reservations they were
 * shown: anything booked after they opened the dialog sends them back to confirm the new list.
 */
async function clearRange(
  tx: Tx,
  args: {
    resourceId: string;
    range: Range;
    now: Date;
    actor: Viewer;
    forMaintenance: boolean;
    agreed: readonly string[];
    reason: string | undefined;
    ignoreId?: string;
  },
): Promise<void> {
  const { resourceId, range, now, actor, agreed, reason } = args;
  const conflicts = await tx.reservation.findMany({
    where: {
      resourceId,
      status: "ACTIVE",
      startsAt: { lt: range.endsAt },
      endsAt: { gt: range.startsAt },
      ...(args.ignoreId ? { id: { not: args.ignoreId } } : {}),
    },
    select: reservationSelect,
    orderBy: { startsAt: "asc" },
  });
  if (conflicts.length === 0) return;

  const mayDisplace =
    args.forMaintenance && actor.role === "ADMIN" && conflicts.every((c) => c.kind === "USAGE");
  if (!mayDisplace) throw new AppError(409, "OVERLAP", { conflicts });
  if (!conflicts.every((c) => agreed.includes(c.id))) {
    throw new AppError(409, "DISPLACEMENT_REQUIRED", { conflicts });
  }
  if (!reason) throw new AppError(400, "REASON_REQUIRED");

  for (const conflict of conflicts) {
    // A usage already under way really happened, so it is shortened. One that has not started is cancelled.
    const shorten = conflict.startsAt <= now && conflict.startsAt < range.startsAt;
    await tx.reservation.update({
      where: { id: conflict.id },
      data: { closeReason: reason, ...(shorten ? { endsAt: range.startsAt } : { status: "CANCELLED" }) },
    });
    await tx.logEntry.create({
      data: {
        action: "RESERVATION_DISPLACED",
        actorId: actor.id,
        resourceId,
        reservationId: conflict.id,
        startsAt: conflict.startsAt,
        endsAt: conflict.endsAt,
        detail: reason,
      },
    });
  }
}

export function createReservations(db: Db) {
  const logRejection = (actor: Viewer, input: CreateReservation, code: string) =>
    db.logEntry.create({
      data: {
        action: "RESERVATION_REJECTED",
        actorId: actor.id,
        resourceId: input.resourceId,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        detail: code,
      },
    });

  async function create(
    actor: Viewer,
    input: CreateReservation,
    idempotencyKey: string,
  ): Promise<{ reservation: ReservationView; replayed: boolean }> {
    const requestHash = hashRequest(input);
    try {
      return await withResourceLock(db, input.resourceId, async (tx, now) => {
        const previous = await tx.reservation.findUnique({
          where: { userId_idempotencyKey: { userId: actor.id, idempotencyKey } },
          select: { ...reservationSelect, requestHash: true },
        });
        if (previous) {
          const { requestHash: previousHash, ...reservation } = previous;
          if (previousHash !== requestHash) throw new AppError(422, "IDEMPOTENCY_KEY_REUSED");
          return { reservation, replayed: true };
        }

        const startsAt = resolveStart(input.startsAt, now);
        if (!startsAt) throw new AppError(400, "START_IN_PAST");
        if (input.endsAt <= startsAt) throw new AppError(400, "END_NOT_AFTER_START");

        const pending = await tx.reservation.findFirst({
          where: {
            resourceId: input.resourceId,
            status: "ACTIVE",
            kind: "MAINTENANCE",
            releasedAt: null,
            endsAt: { lte: now },
          },
          select: { id: true },
        });
        if (pending) throw new AppError(409, "PENDING_RELEASE");

        const range = { startsAt, endsAt: input.endsAt };
        await clearRange(tx, {
          resourceId: input.resourceId,
          range,
          now,
          actor,
          forMaintenance: input.kind === "MAINTENANCE",
          agreed: input.displace ?? [],
          reason: input.reason,
        });

        const reservation = await tx.reservation.create({
          data: {
            ...range,
            resourceId: input.resourceId,
            userId: actor.id,
            kind: input.kind,
            reason: input.reason || null,
            idempotencyKey,
            requestHash,
          },
          select: reservationSelect,
        });
        await tx.logEntry.create({
          data: {
            ...range,
            action: "RESERVATION_CREATED",
            actorId: actor.id,
            resourceId: input.resourceId,
            reservationId: reservation.id,
            detail: input.reason || null,
          },
        });
        return { reservation, replayed: false };
      });
    } catch (error) {
      // The same key used at the same moment on two different items: each holds its own lock, the index decides.
      if (isUniqueViolation(error)) throw new AppError(422, "IDEMPOTENCY_KEY_REUSED");
      const rejected = isOverlapViolation(error) ? new AppError(409, "OVERLAP", { conflicts: [] }) : error;
      if (rejected instanceof AppError && ["OVERLAP", "PENDING_RELEASE"].includes(rejected.code)) {
        // Outside the transaction on purpose: that one was rolled back.
        await logRejection(actor, input, rejected.code);
      }
      throw rejected;
    }
  }

  /** Loads a reservation under its item's lock and checks that this person may do this right now. */
  async function act<T>(
    actor: Viewer,
    id: string,
    action: ReservationAction,
    work: (tx: Tx, reservation: ReservationView, now: Date) => Promise<T>,
  ): Promise<T> {
    const target = await db.reservation.findUnique({ where: { id }, select: { resourceId: true } });
    if (!target) throw new AppError(404, "NOT_FOUND");
    return withResourceLock(db, target.resourceId, async (tx, now) => {
      const reservation = await tx.reservation.findUniqueOrThrow({
        where: { id },
        select: reservationSelect,
      });
      if (!allowedActions(reservation, actor, now).includes(action)) {
        // Something an admin could do right now is a permission problem. Otherwise it is the wrong moment.
        const possible = allowedActions(reservation, { ...actor, role: "ADMIN" }, now).includes(action);
        throw possible
          ? new AppError(403, "FORBIDDEN")
          : new AppError(409, "ACTION_NOT_ALLOWED", { phase: phaseOf(reservation, now) });
      }
      return work(tx, reservation, now);
    });
  }

  const cancel = (actor: Viewer, id: string, reason: string | undefined) =>
    act(actor, id, "cancel", async (tx, r) => {
      if (r.userId !== actor.id && !reason) throw new AppError(400, "REASON_REQUIRED");
      await tx.logEntry.create({
        data: {
          action: "RESERVATION_CANCELLED",
          actorId: actor.id,
          resourceId: r.resourceId,
          reservationId: id,
          startsAt: r.startsAt,
          endsAt: r.endsAt,
          detail: reason || null,
        },
      });
      return tx.reservation.update({
        where: { id },
        data: { status: "CANCELLED", closeReason: reason || null },
        select: reservationSelect,
      });
    });

  const finish = (actor: Viewer, id: string) =>
    act(actor, id, "finish", async (tx, r, now) => {
      // The range may not be empty, even if someone finishes in the same millisecond they started.
      const endsAt = new Date(Math.max(now.getTime(), r.startsAt.getTime() + 1));
      await tx.logEntry.create({
        data: {
          action: "RESERVATION_FINISHED",
          actorId: actor.id,
          resourceId: r.resourceId,
          reservationId: id,
          startsAt: r.startsAt,
          endsAt,
        },
      });
      return tx.reservation.update({
        where: { id },
        data: { endsAt, ...(r.kind === "MAINTENANCE" ? { releasedAt: now } : {}) },
        select: reservationSelect,
      });
    });

  const extend = (actor: Viewer, id: string, input: ExtendInput) =>
    act(actor, id, "extend", async (tx, r, now) => {
      if (input.endsAt <= r.endsAt || input.endsAt <= now) throw new AppError(400, "END_NOT_AFTER_START");
      await clearRange(tx, {
        resourceId: r.resourceId,
        range: { startsAt: r.endsAt, endsAt: input.endsAt },
        now,
        actor,
        forMaintenance: true,
        agreed: input.displace ?? [],
        reason: input.reason,
        ignoreId: id,
      });
      await tx.logEntry.create({
        data: {
          action: "MAINTENANCE_EXTENDED",
          actorId: actor.id,
          resourceId: r.resourceId,
          reservationId: id,
          startsAt: r.startsAt,
          endsAt: input.endsAt,
          detail: input.reason || null,
        },
      });
      return tx.reservation.update({
        where: { id },
        data: { endsAt: input.endsAt },
        select: reservationSelect,
      });
    });

  const release = (actor: Viewer, id: string) =>
    act(actor, id, "release", async (tx, r, now) => {
      await tx.logEntry.create({
        data: {
          action: "MAINTENANCE_RELEASED",
          actorId: actor.id,
          resourceId: r.resourceId,
          reservationId: id,
          startsAt: r.startsAt,
          endsAt: r.endsAt,
        },
      });
      return tx.reservation.update({
        where: { id },
        data: { releasedAt: now },
        select: reservationSelect,
      });
    });

  return { create, cancel, finish, extend, release };
}

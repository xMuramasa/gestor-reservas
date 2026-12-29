import type { TimeRange } from "@shared/rules.ts";
import type { Prisma } from "./generated/client.ts";

/** The parts of a reservation that the API returns. */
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

// The same questions as `overlaps` and `phaseOf` in the shared rules, asked in SQL.

export const overlapping = ({ startsAt, endsAt }: TimeRange) =>
  ({
    status: "ACTIVE",
    startsAt: { lt: endsAt },
    endsAt: { gt: startsAt },
  }) satisfies Prisma.ReservationWhereInput;

export const running = (now: Date) =>
  ({ status: "ACTIVE", startsAt: { lte: now }, endsAt: { gt: now } }) satisfies Prisma.ReservationWhereInput;

export const upcoming = (now: Date) =>
  ({ status: "ACTIVE", startsAt: { gt: now } }) satisfies Prisma.ReservationWhereInput;

/** Maintenance past its end that no admin has released. */
export const pendingRelease = (now: Date) =>
  ({
    status: "ACTIVE",
    kind: "MAINTENANCE",
    releasedAt: null,
    endsAt: { lte: now },
  }) satisfies Prisma.ReservationWhereInput;

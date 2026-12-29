/** Pure rules shared by the API, which enforces them, and the UI, which uses them to show what would happen. */

export const RESERVATION_KINDS = ["USAGE", "MAINTENANCE"] as const;
export type Kind = (typeof RESERVATION_KINDS)[number];
type Role = "USER" | "ADMIN";
export type ItemState = "AVAILABLE" | "IN_USE" | "IN_MAINTENANCE" | "PENDING_RELEASE";
export type ReservationAction = "cancel" | "finish" | "extend" | "release";

export interface TimeRange {
  startsAt: Date;
  endsAt: Date;
}

export interface ReservationLike extends TimeRange {
  userId: string;
  kind: Kind;
  status: "ACTIVE" | "CANCELLED";
  releasedAt: Date | null;
}

export interface Viewer {
  id: string;
  role: Role;
}

export type Phase = "CANCELLED" | "UPCOMING" | "RUNNING" | "PENDING_RELEASE" | "ENDED";

export function phaseOf(r: ReservationLike, now: Date): Phase {
  if (r.status === "CANCELLED") return "CANCELLED";
  if (now < r.startsAt) return "UPCOMING";
  if (now < r.endsAt) return "RUNNING";
  return r.kind === "MAINTENANCE" && r.releasedAt === null ? "PENDING_RELEASE" : "ENDED";
}

/** The state of an item while a reservation of each kind is running. */
export const RUNNING_STATE = { USAGE: "IN_USE", MAINTENANCE: "IN_MAINTENANCE" } as const satisfies Record<
  Kind,
  ItemState
>;

/** An unreleased maintenance wins over anything else: nobody has confirmed that the item is usable. */
export function deriveState<T extends ReservationLike>(
  reservations: readonly T[],
  now: Date,
): { state: ItemState; current: T | null } {
  const pending = reservations.find((r) => phaseOf(r, now) === "PENDING_RELEASE");
  if (pending) return { state: "PENDING_RELEASE", current: pending };
  const running = reservations.find((r) => phaseOf(r, now) === "RUNNING");
  if (!running) return { state: "AVAILABLE", current: null };
  return { state: RUNNING_STATE[running.kind], current: running };
}

export function allowedActions(r: ReservationLike, viewer: Viewer, now: Date): ReservationAction[] {
  const isAdmin = viewer.role === "ADMIN";
  const mayTouch = isAdmin || r.userId === viewer.id;
  switch (phaseOf(r, now)) {
    case "UPCOMING":
      return mayTouch ? ["cancel"] : [];
    case "RUNNING":
      if (!mayTouch) return [];
      return isAdmin && r.kind === "MAINTENANCE" ? ["finish", "extend"] : ["finish"];
    case "PENDING_RELEASE":
      return isAdmin ? ["extend", "release"] : [];
    default:
      return [];
  }
}

const START_TOLERANCE_MS = 60_000;

/**
 * The form works in whole minutes, so "10:40" sent at 10:40:35 is not in the past: it means now.
 * Returns null when the start really is in the past.
 */
export function resolveStart(requested: Date | null, now: Date): Date | null {
  if (requested === null) return now;
  if (requested >= now) return requested;
  return now.getTime() - requested.getTime() < START_TOLERANCE_MS ? now : null;
}

export const overlaps = (a: TimeRange, b: TimeRange): boolean =>
  a.startsAt < b.endsAt && b.startsAt < a.endsAt;

/** Maintenance has to say what is wrong with the item. */
export const needsReason = (kind: Kind): boolean => kind === "MAINTENANCE";

/** Only an admin may put maintenance over what others booked, and never over another maintenance. */
export const mayDisplace = (viewer: Viewer, conflicts: readonly ReservationLike[]): boolean =>
  viewer.role === "ADMIN" && conflicts.every((conflict) => conflict.kind === "USAGE");

/**
 * What maintenance starting at `from` does to a usage in its way. One already under way really happened, so it is
 * shortened to end there. Any other is cancelled.
 */
export const displacementOf = (usage: TimeRange, from: Date, now: Date): "SHORTEN" | "CANCEL" =>
  usage.startsAt <= now && usage.startsAt < from ? "SHORTEN" : "CANCEL";

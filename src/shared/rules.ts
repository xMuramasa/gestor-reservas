/** Pure rules shared by the API, which enforces them, and the UI, which only uses them to show or hide buttons. */

export type Kind = "USAGE" | "MAINTENANCE";
export type Role = "USER" | "ADMIN";
export type ItemState = "AVAILABLE" | "IN_USE" | "IN_MAINTENANCE" | "PENDING_RELEASE";
export type ReservationAction = "cancel" | "finish" | "extend" | "release";

export interface ReservationLike {
  userId: string;
  kind: Kind;
  status: "ACTIVE" | "CANCELLED";
  startsAt: Date;
  endsAt: Date;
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

/** An unreleased maintenance wins over anything else: nobody has confirmed that the item is usable. */
export function deriveState<T extends ReservationLike>(
  reservations: readonly T[],
  now: Date,
): { state: ItemState; current: T | null } {
  const pending = reservations.find((r) => phaseOf(r, now) === "PENDING_RELEASE");
  if (pending) return { state: "PENDING_RELEASE", current: pending };
  const running = reservations.find((r) => phaseOf(r, now) === "RUNNING");
  if (!running) return { state: "AVAILABLE", current: null };
  return { state: running.kind === "USAGE" ? "IN_USE" : "IN_MAINTENANCE", current: running };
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

export function overlaps(a: { startsAt: Date; endsAt: Date }, b: { startsAt: Date; endsAt: Date }): boolean {
  return a.startsAt < b.endsAt && b.startsAt < a.endsAt;
}

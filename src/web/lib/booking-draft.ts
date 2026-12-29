import { type Kind, phaseOf, resolveStart } from "@shared/rules.ts";
import type { CreateReservationInput } from "@shared/schemas.ts";
import type { Booking } from "./api.ts";
import { nextFreeStart } from "./availability.ts";
import type { Item } from "./board.ts";
import { formatTime } from "./format.ts";
import {
  addDays,
  addTime,
  earliest,
  FOREVER,
  HOUR,
  MINUTE,
  snap,
  startOfDay,
  type TimeRange,
} from "./time.ts";

const STEP = 15;
const BOOKABLE_DAYS = 60;

/** What the booking form holds. `startsAt` is ignored while `fromNow` is set. */
export interface BookingDraft {
  itemId: string;
  kind: Kind;
  fromNow: boolean;
  startsAt: Date;
  endsAt: Date;
  reason: string;
}

/** One hour from `startsAt`, or less if the next booking begins before that. */
export function draftAt(itemId: string, startsAt: Date, now: Date, limit = FOREVER): BookingDraft {
  return {
    itemId,
    kind: "USAGE",
    fromNow: startsAt <= now,
    startsAt,
    endsAt: earliest(snap(addTime(startsAt, HOUR), STEP), limit),
    reason: "",
  };
}

/** The first free quarter of an hour of an item. */
export function nextFreeDraft({ id, bookings }: Item, now: Date): BookingDraft {
  const startsAt = nextFreeStart(bookings, now, STEP * MINUTE, now) ?? now;
  const following = bookings.find((booking) => booking.startsAt >= startsAt);
  return draftAt(id, startsAt, now, following?.startsAt);
}

/** In whole minutes, like the form shows it. */
export const draftRange = (draft: BookingDraft, now: Date): TimeRange => ({
  startsAt: draft.fromNow ? snap(now, 1, Math.floor) : draft.startsAt,
  endsAt: draft.endsAt,
});

/** Moving the start keeps the duration, so the end moves along. */
export function moveStart(
  draft: BookingDraft,
  start: Pick<BookingDraft, "fromNow" | "startsAt">,
  now: Date,
): BookingDraft {
  const before = draftRange(draft, now);
  const duration = before.endsAt.getTime() - before.startsAt.getTime();
  const { startsAt } = draftRange({ ...draft, ...start }, now);
  const endsAt = snap(addTime(startsAt, duration > 0 ? duration : HOUR), STEP, Math.round);
  return {
    ...draft,
    ...start,
    endsAt: endsAt > startsAt ? endsAt : addTime(snap(startsAt, STEP), STEP * MINUTE),
  };
}

export type DraftErrors = Partial<Record<"itemId" | "startsAt" | "endsAt" | "reason", string>>;

export function validateDraft(draft: BookingDraft, now: Date): DraftErrors {
  const errors: DraftErrors = {};
  const { startsAt, endsAt } = draftRange(draft, now);
  if (!draft.itemId) errors.itemId = "Elige un ítem.";
  if (!resolveStart(startsAt, now)) {
    errors.startsAt = "Ese inicio ya pasó. Elige otra hora o usa “Desde ahora”.";
  }
  if (endsAt <= startsAt) errors.endsAt = "El término debe ser posterior al inicio.";
  if (draft.kind === "MAINTENANCE" && !draft.reason.trim()) {
    errors.reason = "Escribe el motivo de la mantención.";
  }
  return errors;
}

export const toPayload = (draft: BookingDraft, displace?: string[]): CreateReservationInput => ({
  resourceId: draft.itemId,
  kind: draft.kind,
  startsAt: draft.fromNow ? null : draft.startsAt.toISOString(),
  endsAt: draft.endsAt.toISOString(),
  reason: draft.reason.trim() || undefined,
  displace,
});

/** Mirrors the server: what is already under way ends early, and what has not started is cancelled. */
export const isShortened = (affected: Booking, maintenanceStart: Date, now: Date) =>
  phaseOf(affected, now) !== "UPCOMING" && affected.startsAt < maintenanceStart;

/** The next 60 days, plus the selected one in case it is further away. */
export function dayOptions(selected: Date, now: Date): Date[] {
  const today = startOfDay(now);
  const days = Array.from({ length: BOOKABLE_DAYS }, (_, index) => addDays(today, index));
  const day = startOfDay(selected);
  if (day < today) return [day, ...days];
  return days.some((option) => option.getTime() === day.getTime()) ? days : [...days, day];
}

/** Every quarter of an hour, plus the current minute and the selected one. */
export function timeOptions(selected: Date, now: Date): string[] {
  const midnight = startOfDay(now);
  const quarters = Array.from({ length: 96 }, (_, index) => {
    const time = new Date(midnight);
    time.setMinutes(index * STEP);
    return formatTime(time);
  });
  return [...new Set([...quarters, formatTime(now), formatTime(selected)])].sort();
}

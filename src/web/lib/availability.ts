import { overlaps, phaseOf } from "@shared/rules.ts";
import type { Booking } from "./api.ts";
import { addTime, FOREVER, latest, type TimeRange } from "./time.ts";

/** An overdue maintenance keeps blocking its item until an admin releases it. */
function blockedRanges(bookings: Booking[], now: Date): TimeRange[] {
  return bookings.flatMap((booking) => {
    const phase = phaseOf(booking, now);
    if (phase === "ENDED" || phase === "CANCELLED") return [];
    return { startsAt: booking.startsAt, endsAt: phase === "PENDING_RELEASE" ? FOREVER : booking.endsAt };
  });
}

/** The first moment from `from` with `duration` free ahead, or null when the item is blocked with no end. */
export function nextFreeStart(bookings: Booking[], from: Date, duration: number, now: Date): Date | null {
  const blocked = blockedRanges(bookings, now);
  let start = from;
  while (start < FOREVER) {
    const slot = { startsAt: start, endsAt: addTime(start, duration) };
    const conflicts = blocked.filter((range) => overlaps(range, slot));
    if (conflicts.length === 0) return start;
    start = latest(...conflicts.map((range) => range.endsAt));
  }
  return null;
}

/** What can still be booked inside the window. */
export function freeGaps(bookings: Booking[], window: TimeRange, now: Date): TimeRange[] {
  const gaps: TimeRange[] = [];
  let cursor = latest(window.startsAt, now);
  const blocked = blockedRanges(bookings, now).filter((range) => overlaps(range, window));
  for (const range of [...blocked, { startsAt: window.endsAt, endsAt: window.endsAt }]) {
    if (cursor < range.startsAt) gaps.push({ startsAt: cursor, endsAt: range.startsAt });
    cursor = latest(cursor, range.endsAt);
  }
  return gaps;
}

/**
 * The next free slot as long as the requested one. The board only holds the visible window and the next booking of
 * each item, so it returns null when the slot falls where there could be bookings nobody has loaded.
 */
export function suggestSlot(args: {
  requested: TimeRange;
  bookings: Booking[];
  conflicts: Booking[];
  window: TimeRange;
  now: Date;
}): TimeRange | null {
  const { requested, bookings, conflicts, window, now } = args;
  const duration = requested.endsAt.getTime() - requested.startsAt.getTime();
  const startsAt = nextFreeStart([...bookings, ...conflicts], requested.startsAt, duration, now);
  if (!startsAt || startsAt <= requested.startsAt) return null;

  const slot = { startsAt, endsAt: addTime(startsAt, duration) };
  const next = bookings.find((booking) => phaseOf(booking, now) === "UPCOMING");
  const isLoaded =
    (startsAt >= window.startsAt && slot.endsAt <= window.endsAt) || !next || slot.endsAt <= next.startsAt;
  return isLoaded ? slot : null;
}

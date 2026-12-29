import { addDays, daysBetween, latest, startOfDay, type TimeRange } from "./time.ts";

/** Maps instants to a 0..1 position. Every day shows the same hours, so the nights take no room. */
export interface TimeScale {
  window: TimeRange;
  days: number;
  firstHour: number;
  lastHour: number;
}

const DEFAULT_FIRST_HOUR = 7;
const DEFAULT_LAST_HOUR = 21;

const hourOf = (date: Date) => date.getHours() + date.getMinutes() / 60;

const atHour = (day: Date, hour: number) => {
  const result = startOfDay(day);
  result.setHours(hour);
  return result;
};

/** Shows 07 to 21, and more when a booking or the current time falls outside. */
export function buildScale(window: TimeRange, bookings: TimeRange[], now: Date): TimeScale {
  const visibleHours = (dates: Date[]) =>
    dates.filter((date) => date >= window.startsAt && date < window.endsAt).map(hourOf);
  const starts = visibleHours([now, ...bookings.map((booking) => booking.startsAt)]);
  // Ending at midnight belongs to the day before, whose bar already reaches the edge.
  const ends = visibleHours(bookings.map((booking) => booking.endsAt)).filter((hour) => hour > 0);
  return {
    window,
    days: daysBetween(window.startsAt, window.endsAt),
    firstHour: Math.min(DEFAULT_FIRST_HOUR, ...starts.map(Math.floor), ...ends.map((h) => Math.ceil(h) - 1)),
    lastHour: Math.max(DEFAULT_LAST_HOUR, ...starts.map((h) => Math.floor(h) + 1), ...ends.map(Math.ceil)),
  };
}

export function positionOf(date: Date, { window, days, firstHour, lastHour }: TimeScale): number {
  if (date <= window.startsAt) return 0;
  if (date >= window.endsAt) return 1;
  const withinDay = (hourOf(date) - firstHour) / (lastHour - firstHour);
  return (daysBetween(window.startsAt, date) + Math.min(1, Math.max(0, withinDay))) / days;
}

/** The inverse of `positionOf`, rounded down to `step` minutes. */
export function timeAt(
  position: number,
  { window, days, firstHour, lastHour }: TimeScale,
  step: number,
): Date {
  const x = Math.min(0.9999, Math.max(0, position)) * days;
  const day = Math.floor(x);
  const minutes = (firstHour + (x - day) * (lastHour - firstHour)) * 60;
  const result = addDays(window.startsAt, day);
  result.setHours(0, Math.floor(minutes / step) * step);
  return result;
}

/** Where a range is drawn, or null when none of it is visible. */
export function placeRange({ startsAt, endsAt }: TimeRange, scale: TimeScale) {
  const left = positionOf(startsAt, scale);
  const width = positionOf(endsAt, scale) - left;
  return width > 0 ? { left, width } : null;
}

/** A gap that opens before the visible hours starts, for the user, at the first visible one. */
export const firstVisible = (date: Date, { firstHour }: TimeScale) => latest(date, atHour(date, firstHour));

/** Column headings: the hours of a day, or the days of a week. */
export const columnsOf = ({ window, days, firstHour, lastHour }: TimeScale): Date[] =>
  days === 1
    ? Array.from({ length: lastHour - firstHour }, (_, index) => atHour(window.startsAt, firstHour + index))
    : Array.from({ length: days }, (_, index) => addDays(window.startsAt, index));

export const percent = (fraction: number) => `${(fraction * 100).toFixed(3)}%`;

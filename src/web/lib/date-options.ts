import { formatTime } from "./format.ts";
import { addDays, startOfDay } from "./time.ts";

/** Minutes between the times a form offers. */
export const STEP = 15;
const BOOKABLE_DAYS = 60;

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

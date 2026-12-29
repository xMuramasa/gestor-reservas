/** Plain local time: a day starts at midnight on this device. */

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export interface TimeRange {
  startsAt: Date;
  endsAt: Date;
}

/** The last instant a Date can hold. It keeps "blocked with no end" comparable like any other date. */
export const FOREVER = new Date(8.64e15);

export const addTime = (date: Date, ms: number) => new Date(date.getTime() + ms);
export const earliest = (...dates: Date[]) => new Date(Math.min(...dates.map(Number)));
export const latest = (...dates: Date[]) => new Date(Math.max(...dates.map(Number)));

export const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
export const isSameDay = (a: Date, b: Date) => startOfDay(a).getTime() === startOfDay(b).getTime();

export function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

/** Weeks start on Monday. */
export const startOfWeek = (date: Date) => startOfDay(addDays(date, -((date.getDay() + 6) % 7)));

/** Rounded because a day has 23 or 25 hours when the clock changes. */
export const daysBetween = (from: Date, to: Date) =>
  Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / DAY);

/** Moves to a multiple of `step` minutes within the hour. */
export function snap(date: Date, step: number, round: (value: number) => number = Math.ceil): Date {
  const hour = new Date(date);
  hour.setMinutes(0, 0, 0);
  const minutes = (date.getTime() - hour.getTime()) / MINUTE;
  return addTime(hour, round(minutes / step) * step * MINUTE);
}

/** "2026-12-29", the value of the day selects and of the date in the URL. */
export function dayKey(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Without an offset, the platform reads the string as local time. */
export const fromDayAndTime = (day: string, time: string) => new Date(`${day}T${time}:00`);

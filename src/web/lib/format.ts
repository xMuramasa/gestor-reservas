import type { Metadata } from "@shared/schemas.ts";
import { isSameDay, type TimeRange } from "./time.ts";

const dayFormat = new Intl.DateTimeFormat("es", { weekday: "short", day: "numeric", month: "short" });
const timeFormat = new Intl.DateTimeFormat("es", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** "mar 29 dic". Built from parts because each browser puts its own commas and dots. */
export function formatDay(date: Date): string {
  const parts = dayFormat.formatToParts(date);
  return (["weekday", "day", "month"] as const)
    .map((type) => parts.find((part) => part.type === type)?.value.replace(".", ""))
    .join(" ");
}

/** "mar" */
export const formatWeekday = (date: Date) => formatDay(date).split(" ", 1)[0];

/** "09:05" */
export const formatTime = (date: Date) => timeFormat.format(date);

/** "mar 29 dic, 09:05" */
export const formatDateTime = (date: Date) => `${formatDay(date)}, ${formatTime(date)}`;

/** Only the time when it is today. */
export const formatRelative = (date: Date, now: Date) =>
  isSameDay(date, now) ? formatTime(date) : formatDateTime(date);

/** "09:00 a 13:00" */
export const formatTimes = ({ startsAt, endsAt }: TimeRange) =>
  `${formatTime(startsAt)} a ${formatTime(endsAt)}`;

/** "mar 29 dic, 09:00 a 13:00" or "mar 29 dic, 14:00 al mié 30 dic, 12:00" */
export const formatRange = (range: TimeRange) =>
  isSameDay(range.startsAt, range.endsAt)
    ? `${formatDay(range.startsAt)}, ${formatTimes(range)}`
    : `${formatDateTime(range.startsAt)} al ${formatDateTime(range.endsAt)}`;

interface NamedItem {
  name: string;
  metadata: Metadata;
}

const firstValues = (metadata: Metadata, count: number) =>
  metadata.slice(0, count).map((field) => field.value);

const withValues = ({ name, metadata }: NamedItem, count: number) =>
  metadata.length > 0 ? `${name} (${firstValues(metadata, count).join(", ")})` : name;

/** Shown under the name, because names may repeat: "MBP-0141 · Plata". */
export const itemSummary = ({ metadata }: Pick<NamedItem, "metadata">) =>
  firstValues(metadata, 2).join(" · ");

/** How messages name an item: "MacBook Pro 14 (MBP-0141)". */
export const itemLabel = (item: NamedItem) => withValues(item, 1);

/** How the item select lists it: "MacBook Pro 14 (MBP-0141, Plata)". */
export const itemOption = (item: NamedItem) => withValues(item, 2);

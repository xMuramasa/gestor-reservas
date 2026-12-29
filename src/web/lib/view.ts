import { addDays, dayKey, fromDayAndTime, startOfDay, startOfWeek, type TimeRange } from "./time.ts";

export type Span = "day" | "week";

/** What the URL hash holds, so a reload keeps the view. A null date follows today, also past midnight. */
export type View = { page: "items" } | { page: "log" } | { page: "board"; span: Span; date: Date | null };

const SPAN_SLUG: Record<Span, string> = { day: "dia", week: "semana" };

export function parseView(hash: string): View {
  if (hash === "#/items") return { page: "items" };
  if (hash === "#/registro") return { page: "log" };
  const [, slug, day] = hash.match(/^#\/(dia|semana)(?:\/(\d{4}-\d{2}-\d{2}))?$/) ?? [];
  const date = day ? fromDayAndTime(day, "00:00") : null;
  return {
    page: "board",
    span: slug === SPAN_SLUG.week ? "week" : "day",
    date: date && !Number.isNaN(date.getTime()) ? date : null,
  };
}

export function formatView(view: View): string {
  if (view.page === "items") return "#/items";
  if (view.page === "log") return "#/registro";
  return `#/${SPAN_SLUG[view.span]}${view.date ? `/${dayKey(view.date)}` : ""}`;
}

export function windowOf(span: Span, date: Date): TimeRange {
  const startsAt = span === "week" ? startOfWeek(date) : startOfDay(date);
  // Midnight again, because a day may start at 01:00 when the clock goes forward.
  return { startsAt, endsAt: startOfDay(addDays(startsAt, span === "week" ? 7 : 1)) };
}

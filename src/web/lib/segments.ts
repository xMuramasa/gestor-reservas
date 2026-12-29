import { type Kind, type Phase, phaseOf } from "@shared/rules.ts";
import type { Booking } from "./api.ts";
import { itemStatus } from "./board.ts";
import { FOREVER, type TimeRange } from "./time.ts";

/** Each tone is a class in styles.css, shared by the bars, the phone strip and the legend. */
export type Tone =
  | "tone-usage"
  | "tone-usage-running"
  | "tone-usage-ended"
  | "tone-maintenance"
  | "tone-maintenance-running"
  | "tone-maintenance-ended"
  | "tone-pending";

export interface Segment extends TimeRange {
  booking: Booking;
  tone: Tone;
}

const KIND_TONE = { USAGE: "tone-usage", MAINTENANCE: "tone-maintenance" } as const satisfies Record<
  Kind,
  Tone
>;

function toneOf({ kind }: Booking, phase: Phase): Tone {
  const base = KIND_TONE[kind];
  if (phase === "UPCOMING") return base;
  return phase === "RUNNING" ? `${base}-running` : `${base}-ended`;
}

/** An overdue maintenance is drawn in two parts: what was planned, and the time it keeps blocking since then. */
export function segmentsOf(bookings: Booking[], now: Date): Segment[] {
  const { next } = itemStatus({ bookings }, now);
  return bookings.flatMap((booking) => {
    const { startsAt, endsAt } = booking;
    const phase = phaseOf(booking, now);
    const planned: Segment = { booking, startsAt, endsAt, tone: toneOf(booking, phase) };
    if (phase !== "PENDING_RELEASE") return [planned];
    return [planned, { booking, startsAt: endsAt, endsAt: next?.startsAt ?? FOREVER, tone: "tone-pending" }];
  });
}

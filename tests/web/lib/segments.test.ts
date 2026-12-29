import { expect, it } from "vitest";
import { segmentsOf } from "@/lib/segments.ts";
import { at, booking, NOW } from "../helpers.tsx";

it("draws an overdue maintenance until the next booking", () => {
  const overdue = booking(at("08:00"), at("09:30"), { kind: "MAINTENANCE" });
  const next = booking(at("15:00"), at("16:00"));
  expect(segmentsOf([overdue, next], NOW)).toMatchObject([
    { tone: "tone-maintenance-ended", endsAt: at("09:30") },
    { tone: "tone-pending", startsAt: at("09:30"), endsAt: at("15:00") },
    { tone: "tone-usage" },
  ]);
});

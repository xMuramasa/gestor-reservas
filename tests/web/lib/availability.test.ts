import { expect, it } from "vitest";
import { freeGaps, nextFreeStart, suggestSlot } from "@/lib/availability.ts";
import { HOUR, MINUTE } from "@/lib/time.ts";
import { windowOf } from "@/lib/view.ts";
import { at, booking, NOW } from "../helpers.tsx";

const today = windowOf("day", NOW);
const morning = booking(at("11:00"), at("12:00"));
const noon = booking(at("12:00"), at("13:00"));
const overdue = booking(at("08:00"), at("09:30"), { kind: "MAINTENANCE" });

it("finds the free gaps from now on", () => {
  const ended = booking(at("08:00"), at("09:00"));
  expect(freeGaps([ended, morning, noon], today, NOW)).toEqual([
    { startsAt: NOW, endsAt: at("11:00") },
    { startsAt: at("13:00"), endsAt: today.endsAt },
  ]);
  expect(freeGaps([overdue], today, NOW)).toEqual([]);
});

it("looks for a start with enough time ahead", () => {
  const bookings = [morning, noon];
  expect(nextFreeStart(bookings, NOW, 15 * MINUTE, NOW)).toEqual(NOW);
  expect(nextFreeStart(bookings, NOW, HOUR, NOW)).toEqual(at("13:00"));
  expect(nextFreeStart([overdue], NOW, HOUR, NOW)).toBeNull();
});

it("suggests a slot of the same length, only where everything is loaded", () => {
  const requested = { startsAt: at("11:30"), endsAt: at("12:15") };
  const suggest = (window = today) =>
    suggestSlot({ requested, bookings: [morning], conflicts: [morning, noon], window, now: NOW });
  expect(suggest()).toEqual({ startsAt: at("13:00"), endsAt: at("13:45") });
  expect(suggest(windowOf("day", at("00:00", 31)))).toBeNull();
});

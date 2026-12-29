import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FOREVER } from "@/lib/time.ts";
import { buildScale, columnsOf, placeRange, positionOf, timeAt } from "@/lib/timescale.ts";
import { windowOf } from "@/lib/view.ts";
import { at, NOW } from "../helpers.tsx";

const today = windowOf("day", NOW);
const week = windowOf("week", NOW);

it("maps times to positions and back", () => {
  const scale = buildScale(today, [], NOW);
  expect(positionOf(at("14:00"), scale)).toBe(0.5);
  expect(timeAt(0.5, scale, 30)).toEqual(at("14:00"));
  expect(timeAt(0.52, scale, 30)).toEqual(at("14:00"));
  expect(columnsOf(scale)).toHaveLength(14);
});
it("skips the nights in a week", () => {
  const scale = buildScale(week, [], NOW);
  expect(positionOf(at("14:00", 28), scale)).toBeCloseTo(0.5 / 7);
  expect(positionOf(at("23:00", 28), scale)).toBeCloseTo(1 / 7);
  expect(timeAt(1.5 / 7, scale, 60)).toEqual(at("14:00"));
  expect(columnsOf(scale)[1]).toEqual(at("00:00"));
});
it("grows to fit bookings and the current time", () => {
  const early = { startsAt: at("05:30"), endsAt: at("06:00") };
  const untilMidnight = { startsAt: at("22:15"), endsAt: at("00:00", 30) };
  expect(buildScale(today, [early], NOW)).toMatchObject({ firstHour: 5, lastHour: 21 });
  expect(buildScale(today, [untilMidnight], NOW)).toMatchObject({ firstHour: 7, lastHour: 23 });
  expect(buildScale(today, [], at("23:30"))).toMatchObject({ lastHour: 24 });
});
it("draws nothing for a range outside the window", () => {
  const scale = buildScale(today, [], NOW);
  expect(placeRange({ startsAt: at("09:00", 30), endsAt: at("10:00", 30) }, scale)).toBeNull();
  expect(placeRange({ startsAt: at("14:00"), endsAt: FOREVER }, scale)).toEqual({ left: 0.5, width: 0.5 });
});

describe("the day the clock goes forward", () => {
  const zone = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = "America/Santiago";
  });
  afterAll(() => {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  });

  // 5 September 2027 starts at 01:00: midnight does not exist.
  it.each(["day", "week"] as const)("keeps the hours of the %s view", (span) => {
    const sunday = new Date(2027, 8, 5, 12);
    const window = windowOf(span, sunday);
    expect(window.endsAt).toEqual(new Date(2027, 8, 6));
    if (span === "week") expect(window.startsAt).toEqual(new Date(2027, 7, 30));
    const scale = buildScale(window, [], sunday);
    const nine = new Date(2027, 8, 5, 9);
    expect(timeAt(positionOf(nine, scale) + 0.001, scale, 60)).toEqual(nine);
  });
});

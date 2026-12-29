import { expect, it } from "vitest";
import { dayOptions, timeOptions } from "@/lib/date-options.ts";
import { at, NOW } from "../helpers.tsx";

it("offers quarters plus the current minute and the selected value", () => {
  const times = timeOptions(at("12:07"), NOW);
  expect(times).toHaveLength(98);
  expect(times).toContain("10:40");
  expect(times.indexOf("12:07")).toBe(times.indexOf("12:00") + 1);
  expect(dayOptions(NOW, NOW)).toHaveLength(60);
  expect(dayOptions(new Date(2027, 5, 1), NOW)).toHaveLength(61);
});

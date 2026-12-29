import { expect, it } from "vitest";
import { formatDay, formatRange, formatTime, itemLabel, itemOption, itemSummary } from "@/lib/format.ts";
import { at, item, NOW } from "../helpers.tsx";

it("writes days, times and ranges", () => {
  expect(formatDay(NOW)).toBe("mar 29 dic");
  expect(formatTime(at("00:05"))).toBe("00:05");
  expect(formatRange({ startsAt: at("09:00"), endsAt: at("13:00") })).toBe("mar 29 dic, 09:00 a 13:00");
  expect(formatRange({ startsAt: at("14:00"), endsAt: at("12:00", 30) })).toBe(
    "mar 29 dic, 14:00 al mié 30 dic, 12:00",
  );
});

it("names an item with what tells it apart", () => {
  expect(itemSummary(item())).toBe("MBP-0141 · Plata");
  expect(itemLabel(item())).toBe("MacBook Pro 14 (MBP-0141)");
  expect(itemOption(item())).toBe("MacBook Pro 14 (MBP-0141, Plata)");
  expect(itemLabel(item({ metadata: [] }))).toBe("MacBook Pro 14");
});

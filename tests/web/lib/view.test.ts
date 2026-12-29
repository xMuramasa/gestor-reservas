import { expect, it } from "vitest";
import { formatView, parseView, windowOf } from "@/lib/view.ts";
import { at, NOW } from "../helpers.tsx";

it("survives a round trip through the URL", () => {
  for (const hash of ["#/items", "#/registro", "#/dia", "#/semana/2026-12-29"]) {
    expect(formatView(parseView(hash))).toBe(hash);
  }
});
it("falls back to today", () => {
  const fallback = { page: "board", span: "day", date: null };
  expect(parseView("")).toEqual(fallback);
  expect(parseView("#/dia/2026-99-99")).toEqual(fallback);
});
it("starts the week on Monday", () => {
  const week = windowOf("week", NOW);
  expect(week).toEqual({ startsAt: at("00:00", 28), endsAt: new Date(2027, 0, 4) });
  expect(windowOf("week", new Date(2027, 0, 3))).toEqual(week);
});

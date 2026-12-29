import { expect, it } from "vitest";
import { itemStatus, toBoard } from "@/lib/board.ts";
import { windowOf } from "@/lib/view.ts";
import { at, boardResponse, booking, NOW } from "../helpers.tsx";

it("adds the next booking when the window leaves it out", () => {
  const next = booking(at("09:00", 31), at("10:00", 31));
  const response = boardResponse({ now: NOW, next });
  const board = toBoard(response, windowOf("day", NOW), NOW.getTime() - 5_000);
  expect(board.items[0]?.bookings).toEqual([next]);
  expect(board.clockOffset).toBe(5_000);
});

it("changes state as time goes by", () => {
  const upcoming = booking(at("11:00"), at("12:00"));
  expect(itemStatus({ bookings: [upcoming] }, NOW)).toMatchObject({ state: "AVAILABLE", next: upcoming });
  expect(itemStatus({ bookings: [upcoming] }, at("11:00"))).toMatchObject({ state: "IN_USE", next: null });
});

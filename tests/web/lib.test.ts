import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { BoardResponse, LogEntry } from "@/lib/api.ts";
import { freeGaps, nextFreeStart, suggestSlot } from "@/lib/availability.ts";
import { itemStatus, toBoard } from "@/lib/board.ts";
import {
  dayOptions,
  draftAt,
  isShortened,
  moveStart,
  nextFreeDraft,
  timeOptions,
  validateDraft,
} from "@/lib/booking-draft.ts";
import { formatDay, formatRange, formatTime, itemLabel, itemOption, itemSummary } from "@/lib/format.ts";
import { describeLogEntry } from "@/lib/log.ts";
import { emptyRow, labelSuggestions, toMetadata, validateRows } from "@/lib/metadata-rows.ts";
import { segmentsOf } from "@/lib/segments.ts";
import { FOREVER, HOUR, MINUTE, snap } from "@/lib/time.ts";
import { buildScale, columnsOf, placeRange, positionOf, timeAt } from "@/lib/timescale.ts";
import { formatView, parseView, windowOf } from "@/lib/view.ts";
import { at, booking, ITEM_ID, item, NOW } from "./helpers.tsx";

const today = windowOf("day", NOW);
const week = windowOf("week", NOW);

describe("format", () => {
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
});

describe("view", () => {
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
    expect(week).toEqual({ startsAt: at("00:00", 28), endsAt: new Date(2027, 0, 4) });
    expect(windowOf("week", new Date(2027, 0, 3))).toEqual(week);
  });
});

describe("time scale", () => {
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

describe("availability", () => {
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
});

describe("board", () => {
  it("adds the next booking when the window leaves it out", () => {
    const next = booking(at("09:00", 31), at("10:00", 31));
    const { bookings: _, ...resource } = item();
    const wire = { now: NOW, resources: [{ ...resource, reservations: [], next }] };
    const response = JSON.parse(JSON.stringify(wire)) as BoardResponse;
    const board = toBoard(response, today, NOW.getTime() - 5_000);
    expect(board.items[0]?.bookings).toEqual([next]);
    expect(board.clockOffset).toBe(5_000);
  });

  it("changes state as time goes by", () => {
    const upcoming = booking(at("11:00"), at("12:00"));
    expect(itemStatus({ bookings: [upcoming] }, NOW)).toMatchObject({ state: "AVAILABLE", next: upcoming });
    expect(itemStatus({ bookings: [upcoming] }, at("11:00"))).toMatchObject({ state: "IN_USE", next: null });
  });

  it("draws an overdue maintenance until the next booking", () => {
    const overdue = booking(at("08:00"), at("09:30"), { kind: "MAINTENANCE" });
    const next = booking(at("15:00"), at("16:00"));
    expect(segmentsOf([overdue, next], NOW)).toMatchObject([
      { tone: "tone-maintenance-ended", endsAt: at("09:30") },
      { tone: "tone-pending", startsAt: at("09:30"), endsAt: at("15:00") },
      { tone: "tone-usage" },
    ]);
  });
});

describe("booking draft", () => {
  it("proposes an hour, cut by the next booking", () => {
    expect(draftAt(ITEM_ID, NOW, NOW)).toMatchObject({ fromNow: true, endsAt: at("11:45") });
    const next = booking(at("11:15"), at("12:00"));
    expect(nextFreeDraft(item({ bookings: [next] }), NOW)).toMatchObject({ endsAt: at("11:15") });
  });

  it("keeps the duration when the start moves", () => {
    const draft = { ...draftAt(ITEM_ID, at("12:00"), NOW), endsAt: at("14:00") };
    expect(moveStart(draft, { fromNow: false, startsAt: at("15:30") }, NOW).endsAt).toEqual(at("17:30"));
    expect(moveStart(draft, { fromNow: true, startsAt: NOW }, NOW).endsAt).toEqual(at("12:45"));
  });

  it("validates before sending", () => {
    const draft = draftAt("", at("09:00"), at("08:00"));
    expect(Object.keys(validateDraft({ ...draft, kind: "MAINTENANCE", endsAt: at("08:30") }, NOW))).toEqual([
      "itemId",
      "startsAt",
      "endsAt",
      "reason",
    ]);
    expect(validateDraft(draftAt(ITEM_ID, NOW, NOW), new Date(NOW.getTime() + 30_000))).toEqual({});
  });

  it("offers quarters plus the current minute and the selected value", () => {
    const times = timeOptions(at("12:07"), NOW);
    expect(times).toHaveLength(98);
    expect(times).toContain("10:40");
    expect(times.indexOf("12:07")).toBe(times.indexOf("12:00") + 1);
    expect(dayOptions(NOW, NOW)).toHaveLength(60);
    expect(dayOptions(new Date(2027, 5, 1), NOW)).toHaveLength(61);
  });

  it("knows what the server shortens and what it cancels", () => {
    const running = booking(at("10:00"), at("12:00"));
    const upcoming = booking(at("10:50"), at("12:00"));
    expect(isShortened(running, at("11:00"), NOW)).toBe(true);
    expect(isShortened(upcoming, at("11:00"), NOW)).toBe(false);
  });

  it("snaps within the hour", () => {
    expect(snap(at("10:46"), 15)).toEqual(at("11:00"));
    expect(snap(at("10:46"), 15, Math.round)).toEqual(at("10:45"));
  });
});

describe("metadata rows", () => {
  const row = (id: number, label: string, value: string) => ({ id, label, value });

  it("ignores empty rows and keeps the order", () => {
    const rows = [row(1, " Patente ", "RKLT-45"), row(2, " ", ""), row(3, "Color", " Rojo ")];
    expect(validateRows(rows).size).toBe(0);
    expect(toMetadata(rows)).toEqual([
      { label: "Patente", value: "RKLT-45" },
      { label: "Color", value: "Rojo" },
    ]);
    expect(emptyRow(rows).id).toBe(4);
  });

  it("finds half-filled and repeated rows", () => {
    const errors = validateRows([row(1, "Color", ""), row(2, "", "Rojo"), row(3, "COLOR", "Azul")]);
    expect([...errors].map(([id, error]) => [id, Object.keys(error)])).toEqual([
      [1, ["value"]],
      [2, ["label"]],
      [3, ["label"]],
    ]);
  });

  it("suggests labels in use before the common ones", () => {
    const used = item({
      metadata: [
        { label: "Memoria", value: "32 GB" },
        { label: "color", value: "Gris" },
      ],
    });
    expect(labelSuggestions([used, used])).toEqual([
      "Memoria",
      "color",
      "N.º de serie",
      "Patente",
      "Marca y modelo",
      "Ubicación",
    ]);
  });
});

describe("log", () => {
  it("explains a rejected booking from now", () => {
    const entry: LogEntry = {
      id: "entry",
      action: "RESERVATION_REJECTED",
      actorId: "camila-id",
      actor: { username: "camila" },
      resourceId: ITEM_ID,
      resource: { name: "MacBook Pro 14", metadata: item().metadata },
      reservationId: null,
      reservation: null,
      startsAt: null,
      endsAt: at("12:00").toISOString(),
      detail: "OVERLAP",
      createdAt: NOW.toISOString(),
    };
    expect(describeLogEntry(entry)).toEqual({
      action: "Intento rechazado",
      item: "MacBook Pro 14 (MBP-0141)",
      detail: "Pidió mar 29 dic, 10:40 a 12:00. El horario ya estaba ocupado.",
    });
  });
});

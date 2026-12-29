import {
  allowedActions,
  deriveState,
  displacementOf,
  mayDisplace,
  overlaps,
  phaseOf,
  type ReservationLike,
  resolveStart,
} from "@shared/rules.ts";
import { describe, expect, it } from "vitest";

const at = (time: string) => new Date(`2026-12-29T${time}:00Z`);
const now = at("12:00");
const owner = { id: "owner", role: "USER" } as const;
const other = { id: "other", role: "USER" } as const;
const boss = { id: "boss", role: "ADMIN" } as const;

const reservation = (
  startsAt: string,
  endsAt: string,
  extra: Partial<ReservationLike> = {},
): ReservationLike => ({
  userId: owner.id,
  kind: "USAGE",
  status: "ACTIVE",
  startsAt: at(startsAt),
  endsAt: at(endsAt),
  releasedAt: null,
  ...extra,
});
const upcoming = reservation("13:00", "14:00");
const running = reservation("11:00", "13:00");
const maintenance = reservation("11:00", "13:00", { kind: "MAINTENANCE" });
const overdue = reservation("10:00", "12:00", { kind: "MAINTENANCE" });

describe("phaseOf", () => {
  it.each([
    ["upcoming", upcoming, "UPCOMING"],
    ["running from its first instant", reservation("12:00", "13:00"), "RUNNING"],
    ["usage ended at its last instant", reservation("11:00", "12:00"), "ENDED"],
    ["maintenance ended but not released", overdue, "PENDING_RELEASE"],
    ["maintenance released", { ...overdue, releasedAt: now }, "ENDED"],
    ["cancelled", { ...running, status: "CANCELLED" as const }, "CANCELLED"],
  ])("%s", (_, r, phase) => expect(phaseOf(r, now)).toBe(phase));
});

describe("deriveState", () => {
  it("is available with nothing running", () => {
    expect(deriveState([upcoming], now)).toEqual({ state: "AVAILABLE", current: null });
  });
  it("tells usage and maintenance apart", () => {
    expect(deriveState([running], now).state).toBe("IN_USE");
    expect(deriveState([maintenance], now).state).toBe("IN_MAINTENANCE");
  });
  it("puts an unreleased maintenance before a running usage", () => {
    expect(deriveState([running, overdue], now)).toEqual({ state: "PENDING_RELEASE", current: overdue });
  });
});

describe("allowedActions", () => {
  it.each([
    ["owner, upcoming", upcoming, owner, ["cancel"]],
    ["owner, running", running, owner, ["finish"]],
    ["owner, own maintenance", maintenance, owner, ["finish"]],
    ["owner, own maintenance pending release", overdue, owner, []],
    ["someone else", upcoming, other, []],
    ["admin, any upcoming", upcoming, boss, ["cancel"]],
    ["admin, maintenance", maintenance, boss, ["finish", "extend"]],
    ["admin, pending release", overdue, boss, ["extend", "release"]],
    ["admin, ended", reservation("10:00", "11:00"), boss, []],
  ])("%s", (_, r, viewer, actions) => expect(allowedActions(r, viewer, now)).toEqual(actions));
});

describe("resolveStart", () => {
  it("uses the server time for null and for the current minute", () => {
    const later = new Date(now.getTime() + 35_000);
    expect(resolveStart(null, later)).toEqual(later);
    expect(resolveStart(now, later)).toEqual(later);
  });
  it("keeps the future and refuses the past", () => {
    expect(resolveStart(at("12:30"), now)).toEqual(at("12:30"));
    expect(resolveStart(at("11:59"), now)).toBeNull();
  });
});

describe("overlaps", () => {
  it("treats ranges as half-open", () => {
    expect(overlaps(reservation("10:00", "11:00"), reservation("11:00", "12:00"))).toBe(false);
    expect(overlaps(reservation("10:00", "11:01"), reservation("11:00", "12:00"))).toBe(true);
  });
});

describe("mayDisplace", () => {
  it("lets only an admin, and only over usage", () => {
    expect(mayDisplace(boss, [upcoming, running])).toBe(true);
    expect(mayDisplace(owner, [upcoming])).toBe(false);
    expect(mayDisplace(boss, [upcoming, maintenance])).toBe(false);
  });
});

describe("displacementOf", () => {
  it.each([
    ["under way", running, now, "SHORTEN"],
    ["under way, when the maintenance starts later", running, at("12:30"), "SHORTEN"],
    ["not started yet", upcoming, at("13:30"), "CANCEL"],
    ["starting together with the maintenance", reservation("12:00", "13:00"), now, "CANCEL"],
  ])("%s", (_, usage, from, effect) => expect(displacementOf(usage, from, now)).toBe(effect));
});

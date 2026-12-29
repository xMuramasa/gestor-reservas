import { expect, it } from "vitest";
import { draftAt, moveStart, nextFreeDraft, validateDraft } from "@/lib/booking-draft.ts";
import { at, booking, ITEM_ID, item, NOW } from "../helpers.tsx";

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

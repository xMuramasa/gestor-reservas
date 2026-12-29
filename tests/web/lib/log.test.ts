import { expect, it } from "vitest";
import type { LogEntry } from "@/lib/api.ts";
import { describeLogEntry } from "@/lib/log.ts";
import { at, ITEM_ID, item, NOW } from "../helpers.tsx";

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

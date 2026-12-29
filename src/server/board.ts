import { deriveState, type TimeRange } from "@shared/rules.ts";
import type { Db } from "./db.ts";
import { overlapping, pendingRelease, reservationSelect, running, upcoming } from "./reservation-queries.ts";

/** Every item with its reservations in the window, plus whatever decides its state right now. */
export async function loadBoard(db: Db, window: TimeRange) {
  const now = new Date();
  // One snapshot for both, or a change between them could show two bookings that never coexisted.
  const [resources, nextReservations] = await db.$transaction(
    [
      db.resource.findMany({
        // Names repeat: without the id, equal ones could swap places between two refreshes.
        orderBy: [{ category: "asc" }, { name: "asc" }, { id: "asc" }],
        select: {
          id: true,
          name: true,
          category: true,
          metadata: true,
          reservations: {
            where: { OR: [overlapping(window), running(now), pendingRelease(now)] },
            select: reservationSelect,
            orderBy: { startsAt: "asc" },
          },
        },
      }),
      db.reservation.findMany({
        where: upcoming(now),
        distinct: ["resourceId"],
        orderBy: [{ resourceId: "asc" }, { startsAt: "asc" }],
        select: reservationSelect,
      }),
    ],
    { isolationLevel: "RepeatableRead" },
  );
  const nextByResource = new Map(nextReservations.map((r) => [r.resourceId, r]));
  return {
    now,
    resources: resources.map((resource) => ({
      ...resource,
      state: deriveState(resource.reservations, now).state,
      next: nextByResource.get(resource.id) ?? null,
    })),
  };
}

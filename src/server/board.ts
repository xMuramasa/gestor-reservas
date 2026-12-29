import { deriveState } from "@shared/rules.ts";
import type { Db } from "./db.ts";
import { reservationSelect } from "./reservations.ts";

/** Every item with its reservations in the window, plus whatever decides its state right now. */
export async function loadBoard(db: Db, from: Date, to: Date) {
  const now = new Date();
  // One snapshot for both, or a change between them could show two bookings that never coexisted.
  const [resources, upcoming] = await db.$transaction(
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
            where: {
              status: "ACTIVE",
              OR: [
                { startsAt: { lt: to }, endsAt: { gt: from } },
                { startsAt: { lte: now }, endsAt: { gt: now } },
                { kind: "MAINTENANCE", releasedAt: null, endsAt: { lte: now } },
              ],
            },
            select: reservationSelect,
            orderBy: { startsAt: "asc" },
          },
        },
      }),
      db.reservation.findMany({
        where: { status: "ACTIVE", startsAt: { gt: now } },
        distinct: ["resourceId"],
        orderBy: [{ resourceId: "asc" }, { startsAt: "asc" }],
        select: reservationSelect,
      }),
    ],
    { isolationLevel: "RepeatableRead" },
  );
  const nextByResource = new Map(upcoming.map((r) => [r.resourceId, r]));
  return {
    now,
    resources: resources.map((resource) => {
      const { state, current } = deriveState(resource.reservations, now);
      return {
        ...resource,
        state,
        currentId: current?.id ?? null,
        next: nextByResource.get(resource.id) ?? null,
      };
    }),
  };
}

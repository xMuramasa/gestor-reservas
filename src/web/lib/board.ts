import { deriveState, type ItemState, phaseOf } from "@shared/rules.ts";
import type { Metadata } from "@shared/schemas.ts";
import { type BoardResponse, type Booking, toBooking } from "./api.ts";
import type { TimeRange } from "./time.ts";

export interface Item {
  id: string;
  name: string;
  category: string;
  metadata: Metadata;
  /** Sorted by start: the ones in the window, the current one and the next one. */
  bookings: Booking[];
}

export interface Board {
  window: TimeRange;
  items: Item[];
  serverNow: Date;
  /** Server clock minus device clock, to keep the time moving between fetches. */
  clockOffset: number;
}

export function toBoard(response: BoardResponse, window: TimeRange, deviceNow: number): Board {
  const serverNow = new Date(response.now);
  return {
    window,
    serverNow,
    clockOffset: serverNow.getTime() - deviceNow,
    items: response.resources.map(({ id, name, category, metadata, reservations, next }) => {
      const isNextLoaded = next === null || reservations.some((reservation) => reservation.id === next.id);
      return {
        id,
        name,
        category,
        // Stored as plain JSON, but the server only accepts this shape.
        metadata: metadata as Metadata,
        bookings: (isNextLoaded ? reservations : [...reservations, next])
          .map(toBooking)
          .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime()),
      };
    }),
  };
}

export interface ItemStatus {
  state: ItemState;
  current: Booking | null;
  next: Booking | null;
}

/** Derived here too, and not only on the server, so an item changes state on time between fetches. */
export function itemStatus({ bookings }: Pick<Item, "bookings">, now: Date): ItemStatus {
  return {
    ...deriveState(bookings, now),
    next: bookings.find((booking) => phaseOf(booking, now) === "UPCOMING") ?? null,
  };
}

/** Keeps the server's order: by category, then by name. */
export const groupByCategory = (items: Item[]) =>
  [...new Set(items.map((item) => item.category))].map((category) => ({
    category,
    items: items.filter((item) => item.category === category),
  }));

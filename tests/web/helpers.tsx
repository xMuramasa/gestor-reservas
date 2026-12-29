import { deriveState } from "@shared/rules.ts";
import { QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { vi } from "vitest";
import type { BoardResponse, Booking } from "@/lib/api.ts";
import type { Item } from "@/lib/board.ts";
import { createQueryClient } from "@/lib/query-client.ts";

/** Tuesday 29 December 2026, local time. */
export const at = (time: string, day = 29) => new Date(`2026-12-${String(day).padStart(2, "0")}T${time}:00`);

export const NOW = at("10:40");

const id = (number: number) => `00000000-0000-7000-8000-${String(number).padStart(12, "0")}`;
export const ITEM_ID = id(1);

let lastBooking = 100;

export function booking(startsAt: Date, endsAt: Date, extra: Partial<Booking> = {}): Booking {
  lastBooking += 1;
  return {
    id: id(lastBooking),
    resourceId: ITEM_ID,
    userId: "camila-id",
    user: { username: "camila" },
    kind: "USAGE",
    status: "ACTIVE",
    startsAt,
    endsAt,
    reason: null,
    releasedAt: null,
    ...extra,
  };
}

export const item = (extra: Partial<Item> = {}): Item => ({
  id: ITEM_ID,
  name: "MacBook Pro 14",
  category: "Notebooks",
  metadata: [
    { label: "N.º de serie", value: "MBP-0141" },
    { label: "Color", value: "Plata" },
    { label: "Memoria", value: "32 GB" },
  ],
  bookings: [],
  ...extra,
});

/** What the API answers for a board. Going through JSON turns the dates into text, like the network does. */
export function boardResponse({
  items = [item()],
  now = new Date(),
  next = null,
}: {
  items?: Item[];
  now?: Date;
  next?: Booking | null;
} = {}): BoardResponse {
  const resources = items.map(({ bookings, ...resource }) => {
    const { state } = deriveState(bookings, now);
    return { ...resource, state, reservations: bookings, next };
  });
  return JSON.parse(JSON.stringify({ now, resources }));
}

interface SentRequest {
  method: string;
  path: string;
  key: string | null;
  body: unknown;
}

type Reply = { status: number; body: unknown } | "network-failure";

export const reply = (status: number, body: unknown): Reply => ({ status, body });
export const refuse = (status: number, code: string, details: object = {}): Reply =>
  reply(status, { error: { code, ...details } });

/** Replaces `fetch` and returns the list of requests, which grows as they are sent. */
export function fakeApi(answer: (request: SentRequest) => Reply): SentRequest[] {
  const sent: SentRequest[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const request = {
      method: init.method ?? "GET",
      path: new URL(url, "http://test").pathname,
      key: new Headers(init.headers).get("Idempotency-Key"),
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    };
    sent.push(request);
    const answered = answer(request);
    if (answered === "network-failure") throw new TypeError("Failed to fetch");
    return Response.json(answered.body, { status: answered.status });
  });
  return sent;
}

export const renderWithQueries = (ui: ReactNode) =>
  render(<QueryClientProvider client={createQueryClient()}>{ui}</QueryClientProvider>);

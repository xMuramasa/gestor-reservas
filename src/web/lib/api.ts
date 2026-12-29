import type { InferResponseType } from "hono/client";
import { hc } from "hono/client";
import type { createApp } from "../../server/app.ts";
import type { ErrorCode } from "../../server/errors.ts";

/** Typed from the server's routes: a renamed field or path fails to compile here. */
export const client = hc<ReturnType<typeof createApp>>("/").api;

export type Me = InferResponseType<typeof client.me.$get, 200>;
export type BoardResponse = InferResponseType<typeof client.board.$get, 200>;
type Reservation = BoardResponse["resources"][number]["reservations"][number];
export type LogPage = InferResponseType<typeof client.log.$get, 200>;
export type LogEntry = LogPage["entries"][number];

/** A reservation with its instants as dates, the way the shared rules take them. */
export type Booking = Omit<Reservation, "startsAt" | "endsAt" | "releasedAt"> & {
  startsAt: Date;
  endsAt: Date;
  releasedAt: Date | null;
};

export const toBooking = (reservation: Reservation): Booking => ({
  ...reservation,
  startsAt: new Date(reservation.startsAt),
  endsAt: new Date(reservation.endsAt),
  releasedAt: reservation.releasedAt === null ? null : new Date(reservation.releasedAt),
});

export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode | "NETWORK",
    readonly conflicts: Booking[] = [],
  ) {
    super(code);
  }
}

/** Resolves to the parsed body, or throws an ApiError whose code the UI maps to a message. */
export async function call<T>(
  request: Promise<{ ok: boolean; status: number; json: () => Promise<T> }>,
): Promise<T> {
  const response = await request.catch(() => {
    throw new ApiError("NETWORK");
  });
  if (response.status === 204) return undefined as T;
  if (response.ok) return response.json();
  const body = (await response.json().catch(() => null)) as {
    error?: { code?: ErrorCode; conflicts?: Reservation[] };
  } | null;
  throw new ApiError(body?.error?.code ?? "INTERNAL", body?.error?.conflicts?.map(toBooking));
}

/** crypto.randomUUID only exists on https and localhost, and the two-device test runs over plain http. */
function newIdempotencyKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** One key per distinct payload: a retry repeats its key, so the server never books twice. An edit gets a new one. */
export function createIdempotencyKeys(): (payload: unknown) => string {
  const keys = new Map<string, string>();
  return (payload) => {
    const id = JSON.stringify(payload);
    const key = keys.get(id) ?? newIdempotencyKey();
    keys.set(id, key);
    return key;
  };
}

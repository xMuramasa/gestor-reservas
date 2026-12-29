import type { InferResponseType } from "hono/client";
import { hc } from "hono/client";
import type { createApp } from "../../server/app.ts";
import type { ErrorCode } from "../../server/errors.ts";

/** Typed from the server's routes: a renamed field or path fails to compile here. */
export const client = hc<ReturnType<typeof createApp>>("/").api;

export type Me = InferResponseType<typeof client.me.$get, 200>;
export type Board = InferResponseType<typeof client.board.$get, 200>;
export type Item = Board["resources"][number];
export type Reservation = Item["reservations"][number];
export type LogPage = InferResponseType<typeof client.log.$get, 200>;
export type LogEntry = LogPage["entries"][number];

export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode | "NETWORK",
    readonly conflicts: Reservation[] = [],
  ) {
    super(code);
  }
}

/** Resolves to the parsed body, or throws an ApiError whose code the UI maps to a message. */
export async function call<T>(request: Promise<{ ok: boolean; json: () => Promise<T> }>): Promise<T> {
  const response = await request.catch(() => {
    throw new ApiError("NETWORK");
  });
  if (response.ok) return response.json();
  const body = (await response.json().catch(() => null)) as {
    error?: { code?: ErrorCode; conflicts?: Reservation[] };
  } | null;
  throw new ApiError(body?.error?.code ?? "INTERNAL", body?.error?.conflicts);
}

/** crypto.randomUUID only exists on https and localhost, and the two-device test runs over plain http. */
export function newIdempotencyKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

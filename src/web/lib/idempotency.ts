import type { CreateReservationInput } from "@shared/schemas.ts";

/** crypto.randomUUID only exists on https and localhost, and the two-device test runs over plain http. */
function newKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** One key per distinct request: a retry repeats its key, so the server never books twice. An edit gets a new one. */
export function createIdempotencyKeys(): (request: CreateReservationInput) => string {
  const keys = new Map<string, string>();
  return (request) => {
    const id = JSON.stringify(request);
    const key = keys.get(id) ?? newKey();
    keys.set(id, key);
    return key;
  };
}

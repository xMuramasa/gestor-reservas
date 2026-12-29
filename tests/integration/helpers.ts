import { randomUUID } from "node:crypto";
import type { Kind } from "@shared/rules.ts";
import { createApp } from "../../src/server/app.ts";
import { createDb } from "../../src/server/db.ts";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");

export const db = createDb(url);
const app = createApp(db, { secureCookie: false });

const HOUR = 3_600_000;
export const inHours = (hours: number) => new Date(Date.now() + hours * HOUR);

// biome-ignore lint/suspicious/noExplicitAny: response bodies are asserted field by field in each test
type Body = any;

export interface Client {
  id: string;
  username: string;
  request: (
    method: string,
    path: string,
    body?: unknown,
    key?: string,
  ) => Promise<{ status: number; body: Body }>;
}

async function connect(path: "/users" | "/session", username: string): Promise<Client> {
  const response = await app.request(`/api${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username }),
  });
  if (!response.ok) throw new Error(`sign in failed: ${response.status}`);
  const cookie = response.headers.get("set-cookie")?.split(";")[0] ?? "";
  const { id } = (await response.json()) as { id: string };
  return {
    id,
    username,
    request: async (method, target, body, key) => {
      const res = await app.request(`/api${target}`, {
        method,
        headers: { cookie, "Content-Type": "application/json", ...(key ? { "Idempotency-Key": key } : {}) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      return { status: res.status, body: await res.json() };
    },
  };
}

export const newUser = () => connect("/users", `u-${randomUUID().slice(0, 13)}`);
export const admin = () => connect("/session", "admin");

export const newResource = () =>
  db.resource.create({ data: { name: `item-${randomUUID()}`, category: "Pruebas" } });

export function book(
  client: Client,
  resourceId: string,
  startsAt: Date | null,
  endsAt: Date,
  extra: Record<string, unknown> = {},
  key: string = randomUUID(),
) {
  return client.request(
    "POST",
    "/reservations",
    { resourceId, kind: "USAGE", startsAt, endsAt, ...extra },
    key,
  );
}

/** Writes straight to the table, for states that need a start in the past. */
export const insert = (
  resourceId: string,
  userId: string,
  startsAt: Date,
  endsAt: Date,
  extra: { kind?: Kind; reason?: string } = {},
) =>
  db.reservation.create({
    data: {
      resourceId,
      userId,
      startsAt,
      endsAt,
      kind: extra.kind ?? "USAGE",
      reason: extra.reason ?? null,
      idempotencyKey: randomUUID(),
      requestHash: "direct",
    },
  });

export async function overlappingPairs(resourceId: string): Promise<number> {
  const [row] = await db.$queryRaw<{ n: number }[]>`
    SELECT count(*)::int AS n
    FROM reservation a JOIN reservation b
      ON a.resource_id = b.resource_id AND a.id < b.id
     AND tstzrange(a.starts_at, a.ends_at) && tstzrange(b.starts_at, b.ends_at)
    WHERE a.resource_id = ${resourceId}::uuid AND a.status = 'ACTIVE' AND b.status = 'ACTIVE'`;
  return row?.n ?? -1;
}

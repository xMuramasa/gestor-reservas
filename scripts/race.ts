/**
 * Many people book the same item for the same hour at the same instant, over real HTTP.
 *
 *   bun run race [url] [people]        e.g. bun run race http://192.168.1.20:8080 100
 *
 * Exits with an error unless exactly one wins.
 */
import { randomUUID } from "node:crypto";

const [base = "http://localhost:8080", people = "50"] = process.argv.slice(2);
const count = Number(people);

async function send(path: string, body: unknown, headers: Record<string, string> = {}) {
  return fetch(`${base}/api${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

async function newSession(index: number): Promise<string> {
  const response = await send("/users", { username: `carrera-${randomUUID().slice(0, 8)}-${index}` });
  const cookie = response.headers.get("set-cookie")?.split(";")[0];
  if (!cookie) throw new Error(`could not create user ${index}: HTTP ${response.status}`);
  return cookie;
}

const cookies = await Promise.all(Array.from({ length: count }, (_, index) => newSession(index)));
const created = await send(
  "/resources",
  {
    name: "Ítem de carrera",
    category: "Pruebas",
    metadata: [{ label: "Etiqueta", value: randomUUID().slice(0, 8) }],
  },
  { cookie: cookies[0] ?? "" },
);
const { id: resourceId } = (await created.json()) as { id: string };

const startsAt = new Date(Date.now() + 3_600_000);
const endsAt = new Date(startsAt.getTime() + 3_600_000);
const started = performance.now();
const outcomes = await Promise.all(
  cookies.map(async (cookie) => {
    const response = await send(
      "/reservations",
      { resourceId, kind: "USAGE", startsAt, endsAt },
      { cookie, "Idempotency-Key": randomUUID() },
    );
    const body = (await response.json()) as { error?: { code: string } };
    return response.status === 201 ? "accepted" : `rejected (${response.status} ${body.error?.code})`;
  }),
);
const elapsed = Math.round(performance.now() - started);

const query = new URLSearchParams({ from: startsAt.toISOString(), to: endsAt.toISOString() });
const board = await fetch(`${base}/api/board?${query}`, { headers: { cookie: cookies[0] ?? "" } });
const { resources } = (await board.json()) as { resources: { id: string; reservations: unknown[] }[] };
const stored = resources.find((resource) => resource.id === resourceId)?.reservations.length;

console.log(`${count} simultaneous requests for the same item and hour, answered in ${elapsed} ms`);
console.table(
  Object.entries(Object.groupBy(outcomes, (o) => o)).map(([result, all]) => ({
    result,
    requests: all?.length,
  })),
);
console.log(`Reservations stored: ${stored}`);

const winners = outcomes.filter((outcome) => outcome === "accepted").length;
const clean = outcomes.every((outcome) => outcome === "accepted" || outcome === "rejected (409 OVERLAP)");
if (winners !== 1 || stored !== 1 || !clean) {
  console.error("FAILED: expected exactly one accepted request and only OVERLAP rejections");
  process.exit(1);
}
console.log("OK: exactly one winner");

import { afterAll, describe, expect, it } from "vitest";
import {
  admin,
  book,
  type Client,
  db,
  inHours,
  insert,
  newResource,
  newUser,
  overlappingPairs,
} from "./helpers.ts";

afterAll(() => db.$disconnect());

const maintenance = { kind: "MAINTENANCE", reason: "Cambio de batería" };

async function stateOf(client: Client, resourceId: string) {
  const query = new URLSearchParams({ from: inHours(-12).toISOString(), to: inHours(12).toISOString() });
  const { body } = await client.request("GET", `/board?${query}`);
  return body.resources.find((r: { id: string }) => r.id === resourceId);
}

describe("booking rules", () => {
  it("starts now on the server's clock and refuses the past", async () => {
    const resource = await newResource();
    const user = await newUser();
    expect((await book(user, resource.id, inHours(-1), inHours(1))).body.error.code).toBe("START_IN_PAST");
    expect((await book(user, resource.id, null, inHours(1))).status).toBe(201);
    expect((await stateOf(user, resource.id)).state).toBe("IN_USE");
  });

  it("needs a reason for maintenance, in the API and in the database", async () => {
    const resource = await newResource();
    const user = await newUser();
    const noReason = await book(user, resource.id, inHours(1), inHours(2), { kind: "MAINTENANCE" });
    expect(noReason.body.error.code).toBe("INVALID_REQUEST");
    await expect(
      insert(resource.id, user.id, inHours(1), inHours(2), { kind: "MAINTENANCE" }),
    ).rejects.toThrow(/reservation_maintenance_has_reason/);
  });
});

describe("cancel and finish", () => {
  it("frees the slot when the owner cancels, and nobody else but an admin may", async () => {
    const resource = await newResource();
    const [owner, other, boss] = await Promise.all([newUser(), newUser(), admin()]);
    const first = await book(owner, resource.id, inHours(1), inHours(2));
    expect((await other.request("POST", `/reservations/${first.body.id}/cancel`, {})).status).toBe(403);
    expect((await owner.request("POST", `/reservations/${first.body.id}/cancel`, {})).status).toBe(200);

    const second = await book(other, resource.id, inHours(1), inHours(2));
    expect(second.status).toBe(201);
    const path = `/reservations/${second.body.id}/cancel`;
    expect((await boss.request("POST", path, {})).body.error.code).toBe("REASON_REQUIRED");
    expect((await boss.request("POST", path, { reason: "Se necesita para una demo" })).status).toBe(200);
  });

  it("finishes a running usage now and frees the item at once", async () => {
    const resource = await newResource();
    const [owner, other] = await Promise.all([newUser(), newUser()]);
    const running = await insert(resource.id, owner.id, inHours(-1), inHours(1));
    expect((await owner.request("POST", `/reservations/${running.id}/cancel`, {})).body.error.code).toBe(
      "ACTION_NOT_ALLOWED",
    );
    expect((await owner.request("POST", `/reservations/${running.id}/finish`)).status).toBe(200);
    expect((await book(other, resource.id, null, inHours(1))).status).toBe(201);
  });
});

describe("maintenance over existing bookings", () => {
  it("is refused for regular users", async () => {
    const resource = await newResource();
    const [owner, other] = await Promise.all([newUser(), newUser()]);
    await book(owner, resource.id, inHours(2), inHours(3));
    const attempt = await book(other, resource.id, inHours(1), inHours(5), maintenance);
    expect(attempt.body.error.code).toBe("OVERLAP");
  });

  it("makes the admin confirm exactly the bookings they were shown", async () => {
    const resource = await newResource();
    const [owner, boss] = await Promise.all([newUser(), admin()]);
    const running = await insert(resource.id, owner.id, inHours(-1), inHours(2));
    const later = await book(owner, resource.id, inHours(3), inHours(4));
    const [from, to] = [inHours(1), inHours(6)];

    const ask = await book(boss, resource.id, from, to, maintenance);
    expect(ask.body.error.code).toBe("DISPLACEMENT_REQUIRED");
    const shown = ask.body.error.conflicts.map((c: { id: string }) => c.id);
    expect(shown).toEqual([running.id, later.body.id]);

    // Someone books while the dialog is open: the admin has to see the new list.
    await book(owner, resource.id, inHours(4.1), inHours(5));
    const stale = await book(boss, resource.id, from, to, { ...maintenance, displace: shown });
    expect(stale.body.error.code).toBe("DISPLACEMENT_REQUIRED");
    const all = stale.body.error.conflicts.map((c: { id: string }) => c.id);
    expect(all).toHaveLength(3);

    expect((await book(boss, resource.id, from, to, { ...maintenance, displace: all })).status).toBe(201);
    expect(await overlappingPairs(resource.id)).toBe(0);
    const shortened = await db.reservation.findUniqueOrThrow({ where: { id: running.id } });
    expect(shortened).toMatchObject({ status: "ACTIVE", endsAt: from, closeReason: maintenance.reason });
    const cancelled = await db.reservation.findUniqueOrThrow({ where: { id: later.body.id } });
    expect(cancelled.status).toBe("CANCELLED");
  });
});

describe("maintenance pending release", () => {
  const overdue = async () => {
    const resource = await newResource();
    const [user, boss] = await Promise.all([newUser(), admin()]);
    const reservation = await insert(resource.id, user.id, inHours(-3), inHours(-1), {
      kind: "MAINTENANCE",
      reason: "Pantalla rota",
    });
    return { resource, user, boss, reservation };
  };

  it("keeps the item blocked until an admin releases it", async () => {
    const { resource, user, boss, reservation } = await overdue();
    expect((await stateOf(user, resource.id)).state).toBe("PENDING_RELEASE");
    expect((await book(user, resource.id, null, inHours(1))).body.error.code).toBe("PENDING_RELEASE");
    expect((await user.request("POST", `/reservations/${reservation.id}/release`)).status).toBe(403);
    expect((await boss.request("POST", `/reservations/${reservation.id}/release`)).status).toBe(200);
    expect((await book(user, resource.id, null, inHours(1))).status).toBe(201);
  });

  it("can be extended, displacing later bookings only after confirmation", async () => {
    const { resource, user, boss, reservation } = await overdue();
    const later = await insert(resource.id, user.id, inHours(1), inHours(2));
    const path = `/reservations/${reservation.id}/extend`;
    const endsAt = inHours(4);
    expect((await boss.request("POST", path, { endsAt })).body.error.code).toBe("DISPLACEMENT_REQUIRED");
    const agreed = { endsAt, displace: [later.id], reason: "Falta un repuesto" };
    expect((await boss.request("POST", path, agreed)).status).toBe(200);
    expect((await stateOf(user, resource.id)).state).toBe("IN_MAINTENANCE");
    expect(await overlappingPairs(resource.id)).toBe(0);
  });
});

describe("access", () => {
  it("shows the log only to the admin", async () => {
    const [user, boss] = await Promise.all([newUser(), admin()]);
    expect((await user.request("GET", "/log")).status).toBe(403);
    const { status, body } = await boss.request("GET", "/log?filter=rejected");
    expect(status).toBe(200);
    expect(body.entries.every((e: { action: string }) => e.action === "RESERVATION_REJECTED")).toBe(true);
  });

  it("connects with a role that cannot rewrite the log, delete reservations or change tables", async () => {
    await expect(db.logEntry.updateMany({ data: { detail: "x" } })).rejects.toThrow(/permission denied/);
    await expect(db.logEntry.deleteMany()).rejects.toThrow(/permission denied/);
    await expect(db.reservation.deleteMany()).rejects.toThrow(/permission denied/);
    await expect(
      db.$executeRaw`ALTER TABLE reservation DROP CONSTRAINT reservation_no_overlap`,
    ).rejects.toThrow(/must be owner/);
  });
});

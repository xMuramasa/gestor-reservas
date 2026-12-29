import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { isOverlapViolation } from "../../src/server/db-errors.ts";
import { book, db, inHours, insert, newResource, newUser, overlappingPairs } from "./helpers.ts";

afterAll(() => db.$disconnect());

describe("zero double booking", () => {
  it("accepts exactly one of 100 simultaneous requests from different users", async () => {
    const resource = await newResource();
    const users = await Promise.all(Array.from({ length: 100 }, newUser));
    const [from, to] = [inHours(1), inHours(2)];

    const results = await Promise.all(users.map((user) => book(user, resource.id, from, to)));

    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409 && r.body.error.code === "OVERLAP")).toHaveLength(99);
    expect(await db.reservation.count({ where: { resourceId: resource.id } })).toBe(1);
    const log = await db.logEntry.groupBy({
      by: ["action"],
      where: { resourceId: resource.id },
      _count: true,
    });
    expect(Object.fromEntries(log.map((l) => [l.action, l._count]))).toEqual({
      RESERVATION_CREATED: 1,
      RESERVATION_REJECTED: 99,
    });
  });

  it("never leaves overlaps when the requested ranges only partly overlap", async () => {
    const resource = await newResource();
    const users = await Promise.all(Array.from({ length: 40 }, newUser));
    const results = await Promise.all(
      users.map((user, i) => book(user, resource.id, inHours(1 + i * 0.25), inHours(2 + i * 0.25))),
    );
    expect(results.every((r) => r.status === 201 || r.status === 409)).toBe(true);
    expect(await overlappingPairs(resource.id)).toBe(0);
  });

  it("is still guaranteed by the database when the application lock is bypassed", async () => {
    const resource = await newResource();
    const user = await newUser();
    const [from, to] = [inHours(1), inHours(2)];
    // Few attempts on purpose: without the lock, simultaneous inserts can deadlock while checking the exclusion
    // constraint, and Postgres takes a second to break each deadlock. The result is right either way, only slow.
    const results = await Promise.allSettled(
      Array.from({ length: 8 }, () => insert(resource.id, user.id, from, to)),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    for (const failure of results.filter((r) => r.status === "rejected")) {
      expect(isOverlapViolation(failure.reason) || /40P01|deadlock/.test(String(failure.reason))).toBe(true);
    }
    expect(await db.reservation.count({ where: { resourceId: resource.id } })).toBe(1);
  });

  it("allows back-to-back reservations", async () => {
    const resource = await newResource();
    const user = await newUser();
    const [a, b, c] = [inHours(1), inHours(2), inHours(3)];
    expect((await book(user, resource.id, a, b)).status).toBe(201);
    expect((await book(user, resource.id, b, c)).status).toBe(201);
  });
});

describe("idempotency", () => {
  it("creates one reservation for 50 simultaneous repeats of the same request", async () => {
    const resource = await newResource();
    const user = await newUser();
    const [key, from, to] = [randomUUID(), inHours(1), inHours(2)];
    const results = await Promise.all(
      Array.from({ length: 50 }, () => book(user, resource.id, from, to, {}, key)),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.filter((r) => r.status === 200)).toHaveLength(49);
    expect(new Set(results.map((r) => r.body.id)).size).toBe(1);
  });

  it("rejects a key reused with different details, also on another item", async () => {
    const [first, second] = await Promise.all([newResource(), newResource()]);
    const user = await newUser();
    const [key, from, to] = [randomUUID(), inHours(1), inHours(2)];
    expect((await book(user, first.id, from, to, {}, key)).status).toBe(201);
    expect((await book(user, first.id, from, inHours(3), {}, key)).body.error.code).toBe(
      "IDEMPOTENCY_KEY_REUSED",
    );
    expect((await book(user, second.id, from, to, {}, key)).body.error.code).toBe("IDEMPOTENCY_KEY_REUSED");
  });

  it("treats an empty optional field like a missing one", async () => {
    const [resource, user, key] = [await newResource(), await newUser(), randomUUID()];
    const [from, to] = [inHours(1), inHours(2)];
    const first = await book(user, resource.id, from, to, {}, key);
    const repeat = await book(user, resource.id, from, to, { reason: "", displace: [] }, key);
    expect([first.status, repeat.status]).toEqual([201, 200]);
    expect(repeat.body.id).toBe(first.body.id);
  });

  it("requires a key", async () => {
    const resource = await newResource();
    const user = await newUser();
    const body = { resourceId: resource.id, kind: "USAGE", startsAt: null, endsAt: inHours(1) };
    expect((await user.request("POST", "/reservations", body)).body.error.code).toBe(
      "IDEMPOTENCY_KEY_REQUIRED",
    );
  });
});

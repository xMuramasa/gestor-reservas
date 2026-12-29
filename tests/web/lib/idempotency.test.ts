import { expect, it } from "vitest";
import { createIdempotencyKeys } from "@/lib/idempotency.ts";
import { at, ITEM_ID } from "../helpers.tsx";

it("keeps the key of each distinct request, also after editing back and forth", () => {
  const keyFor = createIdempotencyKeys();
  const request = {
    resourceId: ITEM_ID,
    kind: "USAGE",
    startsAt: null,
    endsAt: at("12:00").toISOString(),
  } as const;
  const edited = { ...request, endsAt: at("13:00").toISOString() };
  const first = keyFor(request);
  expect(keyFor({ ...request })).toBe(first);
  expect(keyFor(edited)).not.toBe(first);
  expect(keyFor(request)).toBe(first);
});

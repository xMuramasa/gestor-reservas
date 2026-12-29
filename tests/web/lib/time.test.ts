import { expect, it } from "vitest";
import { snap } from "@/lib/time.ts";
import { at } from "../helpers.tsx";

it("snaps within the hour", () => {
  expect(snap(at("10:46"), 15)).toEqual(at("11:00"));
  expect(snap(at("10:46"), 15, Math.round)).toEqual(at("10:45"));
});

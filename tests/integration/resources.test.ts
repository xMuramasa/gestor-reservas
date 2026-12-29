import { afterAll, describe, expect, it } from "vitest";
import { db, inHours, newUser } from "./helpers.ts";

afterAll(() => db.$disconnect());

describe("items", () => {
  it("allows repeated names and keeps the fields in the order they were entered", async () => {
    const user = await newUser();
    const create = (metadata: unknown) =>
      user.request("POST", "/resources", { name: "Auto Javier", category: "Vehículos", metadata });
    // Longer label first: as keys of a jsonb object these would come back in another order.
    const red = [
      { label: "Marca y modelo", value: "Mazda 3" },
      { label: "Color", value: "Rojo" },
    ];
    const first = await create(red);
    const second = await create([{ label: "Color", value: "Azul" }]);
    expect([first.status, second.status]).toEqual([201, 201]);

    const query = new URLSearchParams({ from: inHours(-1).toISOString(), to: inHours(1).toISOString() });
    const { body } = await user.request("GET", `/board?${query}`);
    const stored = body.resources.find((r: { id: string }) => r.id === first.body.id);
    expect(stored.metadata).toEqual(red);
    const other = body.resources.find((r: { id: string }) => r.id === second.body.id);
    expect(other.metadata).toEqual([{ label: "Color", value: "Azul" }]);
    // Equal names keep one order, or their rows would swap places as the board refreshes.
    const ids = body.resources
      .filter((r: { name: string }) => r.name === "Auto Javier")
      .map((r: { id: string }) => r.id);
    expect(ids).toEqual([...ids].sort());
  });

  it("accepts an item without fields", async () => {
    const user = await newUser();
    const { status, body } = await user.request("POST", "/resources", {
      name: "Proyector",
      category: "Otros",
    });
    expect(status).toBe(201);
    expect(body.metadata).toEqual([]);
  });

  it.each([
    ["an empty value", [{ label: "Color", value: " " }]],
    ["an empty label", [{ label: "", value: "Rojo" }]],
    [
      "a repeated label",
      [
        { label: "Color", value: "Rojo" },
        { label: "color ", value: "Azul" },
      ],
    ],
    ["an object instead of a list", { Color: "Rojo" }],
  ])("rejects %s", async (_, metadata) => {
    const user = await newUser();
    const { body } = await user.request("POST", "/resources", {
      name: "Auto",
      category: "Vehículos",
      metadata,
    });
    expect(body.error.code).toBe("INVALID_REQUEST");
  });

  it("is a list in the database too", async () => {
    await expect(
      db.resource.create({ data: { name: "Auto", category: "Vehículos", metadata: { Color: "Rojo" } } }),
    ).rejects.toThrow(/resource_metadata_is_list/);
  });
});

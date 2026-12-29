import { describe, expect, it } from "vitest";
import { searchItems } from "@/lib/search.ts";

const thing = (name: string, category: string, fields: Record<string, string>) => ({
  name,
  category,
  metadata: Object.entries(fields).map(([label, value]) => ({ label, value })),
});

const silver = thing("MacBook Pro 14", "Laptops", { "N.º de serie": "MBP-0141", Color: "Plata" });
const black = thing("MacBook Pro 14", "Laptops", { "N.º de serie": "MBP-0142", Color: "Negro espacial" });
const truck = thing("Camioneta Hilux", "Vehículos", { Patente: "PRBA-10", Color: "Blanco" });
const car = thing("Auto Javier", "Vehículos", { Patente: "SKTR-52", Color: "Rojo", Modelo: "Mazda 3" });
const room = thing("Sala Andes", "Salas", { Ubicación: "Piso 3, lado norte" });
const all = [silver, black, truck, car, room];

describe("searchItems", () => {
  it.each([
    ["nothing typed", "  ", all],
    ["part of the name, any case", "macb", [silver, black]],
    ["a metadata value", "rojo", [car]],
    ["a metadata label", "patente", [truck, car]],
    ["without accents", "ubicacion", [room]],
    ["words from different fields, any order", "rojo mazda javier", [car]],
    ["a code without its dash", "mbp0141", [silver]],
    ["only the end of a code", "0142", [black]],
    ["one wrong letter", "camionata", [truck]],
    ["one missing letter", "camoneta", [truck]],
    ["one extra letter", "javvier", [car]],
    ["two swapped letters, still typing", "camoine", [truck]],
    ["one typo in each word", "javeir rojp", [car]],
    ["every word has to match", "javier blanco", []],
    ["a short word gets no correction", "sal andez xy", []],
  ])("%s", (_, query, expected) => expect(searchItems(all, query)).toEqual(expected));

  it("never offers a similar code, because it is another item", () => {
    expect(searchItems(all, "MBP-0143")).toEqual([]);
    expect(searchItems(all, "SKTR-53")).toEqual([]);
  });

  it("puts exact matches before corrected ones", () => {
    const [plate, plata] = [thing("Plato", "Cocina", {}), thing("Bandeja", "Cocina", { Color: "Plata" })];
    expect(searchItems([plate, plata], "plata")).toEqual([plata, plate]);
  });

  it("combines with one category", () => {
    expect(searchItems(all, "", "Vehículos")).toEqual([truck, car]);
    expect(searchItems(all, "blanco", "Vehículos")).toEqual([truck]);
    expect(searchItems(all, "blanco", "Salas")).toEqual([]);
  });
});

import { expect, it } from "vitest";
import { emptyRow, labelSuggestions, toMetadata, validateRows } from "@/lib/metadata-rows.ts";
import { item } from "../helpers.tsx";

const row = (id: number, label: string, value: string) => ({ id, label, value });

it("ignores empty rows and keeps the order", () => {
  const rows = [row(1, " Patente ", "RKLT-45"), row(2, " ", ""), row(3, "Color", " Rojo ")];
  expect(validateRows(rows).size).toBe(0);
  expect(toMetadata(rows)).toEqual([
    { label: "Patente", value: "RKLT-45" },
    { label: "Color", value: "Rojo" },
  ]);
  expect(emptyRow(rows).id).toBe(4);
});

it("finds half-filled and repeated rows", () => {
  const errors = validateRows([row(1, "Color", ""), row(2, "", "Rojo"), row(3, "COLOR", "Azul")]);
  expect([...errors].map(([id, error]) => [id, Object.keys(error)])).toEqual([
    [1, ["value"]],
    [2, ["label"]],
    [3, ["label"]],
  ]);
});

it("suggests labels in use before the common ones", () => {
  const used = item({
    metadata: [
      { label: "Memoria", value: "32 GB" },
      { label: "color", value: "Gris" },
    ],
  });
  expect(labelSuggestions([used, used])).toEqual([
    "Memoria",
    "color",
    "N.º de serie",
    "Patente",
    "Marca y modelo",
    "Ubicación",
  ]);
});

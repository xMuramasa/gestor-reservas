import type { Metadata } from "@shared/schemas.ts";
import type { Item } from "./board.ts";

/** One line of "Características" while it is being edited. */
export interface MetadataRow {
  id: number;
  label: string;
  value: string;
}

export type RowErrors = Partial<Record<"label" | "value", string>>;

const COMMON_LABELS = ["N.º de serie", "Color", "Patente", "Marca y modelo", "Ubicación"];

const normalize = (text: string) => text.trim().toLowerCase();

/** Ids only need to be unique among the rows on screen. */
export const emptyRow = (rows: MetadataRow[]): MetadataRow => ({
  id: Math.max(0, ...rows.map((row) => row.id)) + 1,
  label: "",
  value: "",
});

/** In the order they are shown. Rows left empty are dropped. */
export const toMetadata = (rows: MetadataRow[]): Metadata =>
  rows
    .map(({ label, value }) => ({ label: label.trim(), value: value.trim() }))
    .filter(({ label, value }) => label || value);

/** Errors by row id. A row without problems has no entry. */
export function validateRows(rows: MetadataRow[]): Map<number, RowErrors> {
  const errors = new Map<number, RowErrors>();
  const seen = new Set<string>();
  for (const row of rows) {
    const label = normalize(row.label);
    const value = normalize(row.value);
    if (!label && value) errors.set(row.id, { label: "Escribe qué característica es." });
    else if (label && seen.has(label)) errors.set(row.id, { label: "Ya usaste esta característica." });
    else if (label && !value) errors.set(row.id, { value: "Escribe el valor." });
    if (label) seen.add(label);
  }
  return errors;
}

/** Labels already in use come first, so items of a kind end up described the same way. */
export function labelSuggestions(items: Item[]): string[] {
  const labels = [...items.flatMap((item) => item.metadata.map((field) => field.label)), ...COMMON_LABELS];
  return labels.filter(
    (label, index) => labels.findIndex((other) => normalize(other) === normalize(label)) === index,
  );
}

/** A repeated name is allowed, but without any field nobody could tell the items apart. */
export const isIndistinguishable = (name: string, rows: MetadataRow[], items: Item[]) =>
  toMetadata(rows).length === 0 && items.some((item) => normalize(item.name) === normalize(name));

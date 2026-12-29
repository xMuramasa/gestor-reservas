import { MAX_LENGTH, MAX_METADATA_FIELDS } from "@shared/schemas.ts";
import { PlusIcon, XIcon } from "lucide-react";
import { useRef } from "react";
import { flushSync } from "react-dom";
import { FieldError } from "@/components/field-error.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { emptyRow, type MetadataRow, type RowErrors } from "@/lib/metadata-rows.ts";

interface MetadataFieldsProps {
  rows: MetadataRow[];
  errors: Map<number, RowErrors>;
  suggestions: string[];
  onChange: (rows: MetadataRow[]) => void;
}

export function MetadataFields({ rows, errors, suggestions, onChange }: MetadataFieldsProps) {
  const labelInputs = useRef(new Map<number, HTMLInputElement>());
  const addButton = useRef<HTMLButtonElement>(null);

  const edit = (id: number, change: Partial<MetadataRow>) =>
    onChange(rows.map((row) => (row.id === id ? { ...row, ...change } : row)));

  /** The focus can only move once the new list is on the page. */
  function changeAndFocus(next: MetadataRow[], focused: MetadataRow | undefined) {
    flushSync(() => onChange(next));
    (focused ? labelInputs.current.get(focused.id) : addButton.current)?.focus();
  }

  function add() {
    const row = emptyRow(rows);
    changeAndFocus([...rows, row], row);
  }

  function remove(index: number) {
    const next = rows.filter((_, position) => position !== index);
    // The row that takes its place, or the one before when it was the last.
    changeAndFocus(next, next[index] ?? next.at(-1));
  }

  return (
    <fieldset className="grid min-w-0 gap-2">
      <legend className="mb-1 font-medium">Características</legend>
      <p className="text-muted-foreground">Distinguen este ítem de otros con el mismo nombre.</p>
      {rows.map((row, index) => {
        const error = errors.get(row.id);
        const position = index + 1;
        const errorId = `metadata-${row.id}-error`;
        return (
          <div key={row.id} className="grid gap-1.5">
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2">
              <Input
                ref={(input) => {
                  if (input) labelInputs.current.set(row.id, input);
                  return () => {
                    labelInputs.current.delete(row.id);
                  };
                }}
                aria-label={`Característica ${position}`}
                list="metadata-labels"
                placeholder="Color"
                maxLength={MAX_LENGTH.fieldLabel}
                autoComplete="off"
                value={row.label}
                onChange={(event) => edit(row.id, { label: event.target.value })}
                aria-invalid={Boolean(error?.label)}
                aria-describedby={errorId}
              />
              <Input
                aria-label={`Valor ${position}`}
                placeholder="Rojo"
                maxLength={MAX_LENGTH.fieldValue}
                autoComplete="off"
                value={row.value}
                onChange={(event) => edit(row.id, { value: event.target.value })}
                aria-invalid={Boolean(error?.value)}
                aria-describedby={errorId}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Quitar campo ${row.label.trim() || position}`}
                onClick={() => remove(index)}
              >
                <XIcon aria-hidden />
              </Button>
            </div>
            <FieldError id={errorId}>{error?.label ?? error?.value}</FieldError>
          </div>
        );
      })}
      <datalist id="metadata-labels">
        {suggestions.map((label) => (
          <option key={label} value={label} />
        ))}
      </datalist>
      <Button
        ref={addButton}
        type="button"
        variant="outline"
        className="justify-self-start"
        disabled={rows.length >= MAX_METADATA_FIELDS}
        onClick={add}
      >
        Agregar campo
        <PlusIcon aria-hidden />
      </Button>
    </fieldset>
  );
}

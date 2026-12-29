import { createResourceSchema, MAX_LENGTH } from "@shared/schemas.ts";
import { useMutation } from "@tanstack/react-query";
import { PlusIcon, XIcon } from "lucide-react";
import { type FormEvent, useState } from "react";
import { ErrorAlert } from "@/components/error-alert.tsx";
import { FieldError } from "@/components/field-error.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { useFormAttempt } from "@/hooks/use-form-attempt.ts";
import { MetadataFields } from "@/items/metadata-fields.tsx";
import { call, client } from "@/lib/api.ts";
import { groupByCategory, type Item } from "@/lib/board.ts";
import { errorMessage } from "@/lib/errors.ts";
import { itemLabel } from "@/lib/format.ts";
import {
  emptyRow,
  isIndistinguishable,
  labelSuggestions,
  toMetadata,
  validateRows,
} from "@/lib/metadata-rows.ts";

const { name: nameSchema, category: categorySchema } = createResourceSchema.shape;

interface AddItemDialogProps {
  items: Item[];
  onClose: () => void;
  onAdded: (message: string) => void;
}

export function AddItemDialog({ items, onClose, onAdded }: AddItemDialogProps) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [rows, setRows] = useState(() => [emptyRow([])]);
  const { formRef, showErrors, rejectSubmit } = useFormAttempt();

  const add = useMutation({
    mutationFn: (item: Pick<Item, "name" | "category" | "metadata">) =>
      call(client.resources.$post({ json: item })),
    onSuccess: (_, item) => onAdded(`Ítem agregado: ${itemLabel(item)}`),
  });

  const nameError = nameSchema.safeParse(name).success
    ? undefined
    : "Escribe un nombre de al menos 2 caracteres.";
  const categoryError = categorySchema.safeParse(category).success
    ? undefined
    : "Escribe una categoría de al menos 2 caracteres.";
  const rowErrors = validateRows(rows);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (nameError || categoryError || rowErrors.size > 0) return rejectSubmit();
    add.mutate({ name: name.trim(), category: category.trim(), metadata: toMetadata(rows) });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Agregar ítem</DialogTitle>
          <DialogDescription>Quedará disponible para todo el equipo.</DialogDescription>
        </DialogHeader>
        <form ref={formRef} onSubmit={submit} noValidate className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="item-name">Nombre</Label>
            <Input
              id="item-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={MAX_LENGTH.name}
              autoComplete="off"
              placeholder="Por ejemplo, Notebook 03"
              aria-invalid={showErrors && Boolean(nameError)}
              aria-describedby="item-name-hint item-name-error"
            />
            <p id="item-name-hint" role="status" className="text-warning-foreground empty:hidden">
              {isIndistinguishable(name, rows, items) &&
                "Ya existe otro ítem con este nombre. Agrega un campo para distinguirlos."}
            </p>
            <FieldError id="item-name-error">{showErrors ? nameError : undefined}</FieldError>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="item-category">Categoría</Label>
            <Input
              id="item-category"
              list="item-categories"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              maxLength={MAX_LENGTH.category}
              autoComplete="off"
              placeholder="Por ejemplo, Notebooks"
              aria-invalid={showErrors && Boolean(categoryError)}
              aria-describedby="item-category-error"
            />
            <datalist id="item-categories">
              {groupByCategory(items).map((group) => (
                <option key={group.category} value={group.category} />
              ))}
            </datalist>
            <FieldError id="item-category-error">{showErrors ? categoryError : undefined}</FieldError>
          </div>
          <MetadataFields
            rows={rows}
            errors={showErrors ? rowErrors : new Map()}
            suggestions={labelSuggestions(items)}
            onChange={setRows}
          />
          {add.error && <ErrorAlert title={errorMessage(add.error)} />}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cerrar
                <XIcon aria-hidden />
              </Button>
            </DialogClose>
            <Button type="submit" disabled={add.isPending}>
              Agregar ítem
              <PlusIcon aria-hidden />
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

import { PackageIcon, PlusIcon, SearchIcon, SearchXIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { BookingDialog } from "@/booking/booking-dialog.tsx";
import { EmptyState } from "@/components/empty-state.tsx";
import { LoadError } from "@/components/load-error.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { useBoard, useServerNow } from "@/hooks/use-board.ts";
import { AddItemDialog } from "@/items/add-item-dialog.tsx";
import { ItemsTable } from "@/items/items-table.tsx";
import { groupByCategory } from "@/lib/board.ts";
import { type BookingDraft, nextFreeDraft } from "@/lib/booking-draft.ts";
import { searchItems } from "@/lib/search.ts";
import { windowOf } from "@/lib/view.ts";

type OpenDialog = { type: "add-item" } | { type: "booking"; draft: BookingDraft };

/** Every item, to find one by what is known about it and book it. */
export function ItemsPage() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const { data: board, error, refetch } = useBoard(windowOf("day", new Date()));
  const now = useServerNow(board);

  const items = board?.items ?? [];
  const found = searchItems(items, query, category);
  const isFiltered = query.trim() !== "" || category !== "";

  const close = () => setDialog(null);
  const finish = (message: string) => {
    close();
    toast.success(message);
  };
  const clearFilters = () => {
    setQuery("");
    setCategory("");
  };
  const addButton = (
    <Button variant="outline" onClick={() => setDialog({ type: "add-item" })}>
      Agregar ítem
      <PlusIcon aria-hidden />
    </Button>
  );

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight">Ítems</h1>
        {items.length > 0 && addButton}
      </div>
      {!board && error && (
        <LoadError title="No pudimos cargar los ítems" error={error} onRetry={() => refetch()} />
      )}
      {!board && !error && (
        <div role="status">
          <span className="sr-only">Cargando los ítems</span>
          <Skeleton className="h-80" />
        </div>
      )}
      {board && items.length === 0 && (
        <EmptyState
          icon={PackageIcon}
          title="Todavía no hay ítems"
          description="Agrega el primer notebook, teléfono, vehículo o sala para empezar a reservar."
        >
          {addButton}
        </EmptyState>
      )}
      {items.length > 0 && (
        <>
          <search className="mb-3 flex flex-wrap items-center gap-2">
            <div className="relative w-80 max-md:w-full">
              <SearchIcon
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                type="search"
                aria-label="Buscar ítems"
                placeholder="Nombre, patente, color..."
                autoComplete="off"
                className="pl-9"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
            <NativeSelect
              aria-label="Categoría"
              className="max-md:flex-1"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              <NativeSelectOption value="">Todas las categorías</NativeSelectOption>
              {groupByCategory(items).map((group) => (
                <NativeSelectOption key={group.category}>{group.category}</NativeSelectOption>
              ))}
            </NativeSelect>
            <p role="status" className="ml-auto text-muted-foreground">
              {isFiltered ? `${found.length} de ${items.length} ítems` : `${items.length} ítems`}
            </p>
          </search>
          {found.length > 0 ? (
            <ItemsTable
              items={found}
              now={now}
              onBook={(item) => setDialog({ type: "booking", draft: nextFreeDraft(item, now) })}
            />
          ) : (
            <EmptyState
              icon={SearchXIcon}
              title="Ningún ítem coincide"
              description="Prueba con menos palabras o con otra categoría."
            >
              <Button variant="outline" onClick={clearFilters}>
                Limpiar filtros
                <XIcon aria-hidden />
              </Button>
            </EmptyState>
          )}
        </>
      )}

      {dialog?.type === "add-item" && <AddItemDialog items={items} onClose={close} onAdded={finish} />}
      {dialog?.type === "booking" && board && (
        <BookingDialog
          board={board}
          now={now}
          initialDraft={dialog.draft}
          onClose={close}
          onBooked={(_, message) => finish(message)}
        />
      )}
    </>
  );
}

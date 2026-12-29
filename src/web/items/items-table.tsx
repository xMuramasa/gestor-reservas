import { CalendarPlusIcon } from "lucide-react";
import { ItemState } from "@/components/item-state.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table.tsx";
import { type Item, itemStatus } from "@/lib/board.ts";
import { formatRange, itemLabel } from "@/lib/format.ts";
import { cn } from "@/lib/utils.ts";

const COLUMNS = ["Ítem", "Categoría", "Características", "Estado", "Próxima reserva"];
const CELL = "px-3 py-2.5 whitespace-normal max-md:w-full max-md:p-0";

interface ItemsTableProps {
  items: Item[];
  now: Date;
  onBook: (item: Item) => void;
}

/** On a phone each row becomes a small card. The roles keep it a table for screen readers. */
export function ItemsTable({ items, now, onBook }: ItemsTableProps) {
  return (
    <div className="overflow-hidden rounded-lg border">
      <Table role="table" aria-label="Ítems" className="max-md:block">
        <TableHeader role="rowgroup" className="max-md:sr-only">
          <TableRow role="row">
            {COLUMNS.map((column) => (
              <TableHead key={column} role="columnheader" className="px-3 font-normal text-muted-foreground">
                {column}
              </TableHead>
            ))}
            <TableHead role="columnheader">
              <span className="sr-only">Acciones</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody role="rowgroup" className="max-md:block">
          {items.map((item) => (
            <ItemRow key={item.id} item={item} now={now} onBook={() => onBook(item)} />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function ItemRow({ item, now, onBook }: { item: Item; now: Date; onBook: () => void }) {
  const status = itemStatus(item, now);
  const label = itemLabel(item);
  return (
    <TableRow role="row" aria-label={label} className="max-md:grid max-md:gap-1.5 max-md:p-3">
      <TableCell role="cell" className={cn(CELL, "font-semibold wrap-anywhere max-md:text-base")}>
        {item.name}
      </TableCell>
      <TableCell role="cell" className={cn(CELL, "text-muted-foreground")}>
        {item.category}
      </TableCell>
      <TableCell role="cell" className={CELL}>
        <ul className="flex flex-wrap gap-x-4 gap-y-0.5">
          {item.metadata.map((field) => (
            <li key={field.label} className="wrap-anywhere">
              <span className="text-muted-foreground">{field.label}:</span> {field.value}
            </li>
          ))}
        </ul>
      </TableCell>
      <TableCell role="cell" className={CELL}>
        <ItemState status={status} now={now} className="flex-wrap" />
      </TableCell>
      <TableCell role="cell" className={cn(CELL, "text-muted-foreground")}>
        {status.next ? (
          <>
            <span className="md:sr-only">Próxima reserva: </span>
            {formatRange(status.next)}
          </>
        ) : (
          "Sin próximas reservas"
        )}
      </TableCell>
      <TableCell role="cell" className={cn(CELL, "text-right max-md:mt-1.5")}>
        <Button
          variant="outline"
          aria-label={`Reservar ${label}`}
          disabled={status.state === "PENDING_RELEASE"}
          onClick={onBook}
          className="max-md:w-full"
        >
          Reservar
          <CalendarPlusIcon aria-hidden />
        </Button>
      </TableCell>
    </TableRow>
  );
}

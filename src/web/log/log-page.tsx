import type { LogQuery } from "@shared/schemas.ts";
import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { BanIcon, CheckIcon, ChevronDownIcon, ListIcon } from "lucide-react";
import { useState } from "react";
import { EmptyState } from "@/components/empty-state.tsx";
import { LoadError } from "@/components/load-error.tsx";
import { Segmented } from "@/components/segmented.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table.tsx";
import { call, client, type LogEntry } from "@/lib/api.ts";
import { errorMessage } from "@/lib/errors.ts";
import { formatDateTime } from "@/lib/format.ts";
import { describeLogEntry } from "@/lib/log.ts";
import { cn } from "@/lib/utils.ts";

type LogFilter = LogQuery["filter"];

const FILTER_OPTIONS = [
  { value: "all" as const, label: "Todo", icon: ListIcon },
  { value: "actions" as const, label: "Acciones", icon: CheckIcon },
  { value: "rejected" as const, label: "Rechazados", icon: BanIcon },
];

const COLUMNS = ["Hora", "Usuario", "Acción", "Ítem", "Detalle"];

export function LogPage() {
  const [filter, setFilter] = useState<LogFilter>("all");
  const log = useInfiniteQuery({
    queryKey: ["log", filter],
    queryFn: ({ pageParam }) => call(client.log.$get({ query: { filter, before: pageParam } })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextBefore ?? undefined,
    placeholderData: keepPreviousData,
  });
  const entries = log.data?.pages.flatMap((page) => page.entries) ?? [];
  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3 max-md:flex-wrap">
        <h1 className="text-xl font-semibold tracking-tight">Registro</h1>
        <Segmented<LogFilter>
          label="Filtrar registro"
          value={filter}
          options={FILTER_OPTIONS}
          onChange={setFilter}
          className="max-md:w-full"
        />
      </div>
      {log.isPending && (
        <div role="status">
          <span className="sr-only">Cargando el registro</span>
          <Skeleton className="h-80" />
        </div>
      )}
      {log.isLoadingError && (
        <LoadError title="No pudimos cargar el registro" error={log.error} onRetry={() => log.refetch()} />
      )}
      {log.isSuccess && entries.length === 0 && (
        <EmptyState
          icon={ListIcon}
          title="No hay nada que mostrar"
          description="Aquí aparecerá lo que haga el equipo con los ítems y las reservas."
        />
      )}
      {entries.length > 0 && <LogTable entries={entries} />}
      {log.hasNextPage && (
        <div className="mt-4 grid justify-items-center gap-2">
          {log.isFetchNextPageError && (
            <p role="alert" className="text-destructive">
              {errorMessage(log.error)}
            </p>
          )}
          <Button variant="outline" disabled={log.isFetchingNextPage} onClick={() => log.fetchNextPage()}>
            Cargar más
            <ChevronDownIcon aria-hidden />
          </Button>
        </div>
      )}
    </>
  );
}

/** On a phone each row becomes a small card. The roles keep it a table for screen readers. */
function LogTable({ entries }: { entries: LogEntry[] }) {
  return (
    <div className="overflow-hidden rounded-lg border">
      <Table role="table" aria-label="Registro de acciones" className="max-md:block">
        <TableHeader role="rowgroup" className="max-md:sr-only">
          <TableRow role="row">
            {COLUMNS.map((column) => (
              <TableHead key={column} role="columnheader" className="px-3 font-normal text-muted-foreground">
                {column}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody role="rowgroup" className="max-md:block">
          {entries.map((entry) => (
            <LogRow key={entry.id} entry={entry} />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

const CELL = "px-3 py-2.5 align-top max-md:p-0";

function LogRow({ entry }: { entry: LogEntry }) {
  const { action, item, detail } = describeLogEntry(entry);
  const isRejected = entry.action === "RESERVATION_REJECTED";
  return (
    <TableRow
      role="row"
      className={cn(
        "max-md:flex max-md:flex-wrap max-md:gap-x-2.5 max-md:gap-y-1 max-md:p-3",
        isRejected && "bg-red-50 hover:bg-red-100/70",
      )}
    >
      <TableCell role="cell" className={cn(CELL, "max-md:text-muted-foreground")}>
        {formatDateTime(new Date(entry.createdAt))}
      </TableCell>
      <TableCell role="cell" className={cn(CELL, "max-md:ml-auto")}>
        {entry.actor.username}
      </TableCell>
      <TableCell role="cell" className={cn(CELL, "max-md:order-2")}>
        {isRejected ? (
          <Badge className="rounded-md bg-destructive font-semibold">
            <BanIcon aria-hidden />
            {action}
          </Badge>
        ) : (
          action
        )}
      </TableCell>
      <TableCell
        role="cell"
        className={cn(CELL, "min-w-40 whitespace-normal wrap-anywhere max-md:order-1 max-md:w-full")}
      >
        {item}
      </TableCell>
      <TableCell
        role="cell"
        className={cn(
          CELL,
          "min-w-60 whitespace-normal wrap-anywhere max-md:order-3 max-md:w-full max-md:text-muted-foreground",
        )}
      >
        {detail}
      </TableCell>
    </TableRow>
  );
}

import type { Metadata } from "@shared/schemas.ts";
import type { LogEntry } from "./api.ts";
import { formatDateTime, formatRange, itemLabel } from "./format.ts";

const ACTION_TEXT: Record<LogEntry["action"], string> = {
  USER_CREATED: "Creó usuario",
  RESOURCE_CREATED: "Agregó ítem",
  RESERVATION_CREATED: "Creó reserva",
  RESERVATION_REJECTED: "Intento rechazado",
  RESERVATION_CANCELLED: "Canceló reserva",
  RESERVATION_FINISHED: "Finalizó reserva",
  RESERVATION_DISPLACED: "Desplazó reserva",
  MAINTENANCE_EXTENDED: "Extendió mantención",
  MAINTENANCE_RELEASED: "Liberó ítem",
};

/** Where the general text would call a maintenance a booking. */
const MAINTENANCE_TEXT: Partial<typeof ACTION_TEXT> = {
  RESERVATION_CREATED: "Programó mantención",
  RESERVATION_CANCELLED: "Canceló mantención",
  RESERVATION_FINISHED: "Finalizó mantención",
};

const REJECTION_TEXT: Record<string, string> = {
  OVERLAP: "El horario ya estaba ocupado.",
  PENDING_RELEASE: "Mantención pendiente de liberación.",
};

function describeDetail({ action, detail, ...entry }: LogEntry): string {
  if (!entry.endsAt) return detail ?? "";
  const endsAt = new Date(entry.endsAt);
  // A rejected "from now" has no start: it is the moment of the attempt.
  const range = formatRange({ startsAt: new Date(entry.startsAt ?? entry.createdAt), endsAt });
  const reason = detail ? `. Motivo: ${detail}` : "";
  switch (action) {
    case "RESERVATION_REJECTED":
      return `Pidió ${range}. ${REJECTION_TEXT[detail ?? ""] ?? ""}`.trim();
    case "RESERVATION_FINISHED":
      return `Terminó el ${formatDateTime(endsAt)}`;
    case "MAINTENANCE_EXTENDED":
      return `Nuevo término: ${formatDateTime(endsAt)}${reason}`;
    case "MAINTENANCE_RELEASED":
      return `Mantención vencida el ${formatDateTime(endsAt)}`;
    default:
      return `${range}${reason}`;
  }
}

export const describeLogEntry = (entry: LogEntry) => ({
  action:
    (entry.reservation?.kind === "MAINTENANCE" && MAINTENANCE_TEXT[entry.action]) ||
    ACTION_TEXT[entry.action],
  item: entry.resource
    ? itemLabel({ name: entry.resource.name, metadata: entry.resource.metadata as Metadata })
    : "",
  detail: describeDetail(entry),
});

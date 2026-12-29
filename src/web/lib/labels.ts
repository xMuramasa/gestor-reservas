import type { ItemState, Kind, Phase } from "@shared/rules.ts";

/** Names what a booking is. Usage and maintenance share bar, form and details: only these texts change. */
export const KIND_TEXT: Record<Kind, { name: string; noun: string; create: string; finish: string }> = {
  USAGE: { name: "Uso", noun: "Reserva", create: "Reservar", finish: "Finalizar uso ahora" },
  MAINTENANCE: {
    name: "Mantención",
    noun: "Mantención",
    create: "Programar mantención",
    finish: "Finalizar mantención ahora",
  },
};

export const STATE_TEXT: Record<ItemState, string> = {
  AVAILABLE: "Disponible",
  IN_USE: "Reservado",
  IN_MAINTENANCE: "En mantención",
  PENDING_RELEASE: "Pendiente de liberación",
};

export const PHASE_TEXT: Record<Phase, string> = {
  CANCELLED: "Cancelada",
  UPCOMING: "Programada",
  RUNNING: "En curso",
  PENDING_RELEASE: "Pendiente de liberación",
  ENDED: "Finalizada",
};

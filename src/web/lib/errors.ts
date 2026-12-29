import type { ApiError } from "./api.ts";

const MESSAGES: Record<ApiError["code"], string> = {
  UNAUTHENTICATED: "Tu sesión terminó. Ingresa de nuevo.",
  FORBIDDEN: "No tienes permiso para hacer esto.",
  NOT_FOUND: "Ya no existe. Actualizamos el tablero.",
  USER_NOT_FOUND: "Ese usuario no existe.",
  USERNAME_TAKEN: "Alguien acaba de crear ese usuario. Ingresa con él o elige otro.",
  INVALID_REQUEST: "Hay datos que no son válidos. Revisa el formulario.",
  START_IN_PAST: "Ese inicio ya pasó. Elige otra hora o usa “Desde ahora”.",
  END_NOT_AFTER_START: "El término debe ser posterior al inicio y a la hora actual.",
  REASON_REQUIRED: "Escribe el motivo.",
  OVERLAP: "Ese horario ya no está libre.",
  PENDING_RELEASE: "El ítem está pendiente de liberación.",
  DISPLACEMENT_REQUIRED: "Esta mantención afecta reservas que debes confirmar.",
  ACTION_NOT_ALLOWED: "La reserva cambió y esta acción ya no corresponde. Actualizamos el tablero.",
  IDEMPOTENCY_KEY_REQUIRED: "No pudimos enviar la reserva. Recarga la página y vuelve a intentarlo.",
  IDEMPOTENCY_KEY_REUSED:
    "Esta reserva ya se envió con otros datos. Cierra el formulario y vuelve a intentarlo.",
  INTERNAL: "Algo falló de nuestro lado. Vuelve a intentarlo.",
  NETWORK: "No pudimos conectarnos. Revisa tu conexión y vuelve a intentarlo.",
};

export const errorMessage = (error: ApiError) => MESSAGES[error.code];

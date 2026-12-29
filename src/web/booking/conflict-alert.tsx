import { phaseOf } from "@shared/rules.ts";
import { ArrowRightIcon } from "lucide-react";
import { ErrorAlert } from "@/components/error-alert.tsx";
import { Button } from "@/components/ui/button.tsx";
import type { Booking } from "@/lib/api.ts";
import type { Item } from "@/lib/board.ts";
import { formatRange, formatTimes, itemLabel } from "@/lib/format.ts";
import { isSameDay, type TimeRange } from "@/lib/time.ts";

interface ConflictAlertProps {
  item: Item;
  /** Missing when the database, and not the server's own check, caught the overlap. */
  conflict: Booking | undefined;
  isPendingRelease: boolean;
  now: Date;
  requested: TimeRange;
  slot: TimeRange | null;
  onUseSlot: (slot: TimeRange) => void;
}

export function ConflictAlert(props: ConflictAlertProps) {
  const { item, conflict, isPendingRelease, now, requested, slot, onUseSlot } = props;
  const name = itemLabel(item);
  let explanation = `Alguien acaba de reservar ${name}. Elige otra hora u otro ítem.`;
  if (isPendingRelease || (conflict && phaseOf(conflict, now) === "PENDING_RELEASE")) {
    explanation = `${name} está pendiente de liberación. Un administrador debe extender o liberar la mantención antes de una nueva reserva.`;
  } else if (conflict?.kind === "MAINTENANCE") {
    explanation = `${name} tiene una mantención de ${conflict.user.username}: ${formatRange(conflict)}. Elige otra hora u otro ítem.`;
  } else if (conflict) {
    explanation = `${conflict.user.username} tomó ${name} primero: ${formatRange(conflict)}. Elige otra hora u otro ítem.`;
  }
  const isRequestedDay =
    slot && isSameDay(slot.startsAt, requested.startsAt) && isSameDay(slot.startsAt, slot.endsAt);
  return (
    <ErrorAlert title="Ese horario ya no está libre">
      <p className="wrap-anywhere">{explanation}</p>
      {slot && (
        <Button
          type="button"
          variant="outline"
          className="h-auto min-h-9 py-1.5 text-left whitespace-normal max-md:min-h-11"
          onClick={() => onUseSlot(slot)}
        >
          Usar {isRequestedDay ? formatTimes(slot) : formatRange(slot)}
          <ArrowRightIcon aria-hidden />
        </Button>
      )}
    </ErrorAlert>
  );
}

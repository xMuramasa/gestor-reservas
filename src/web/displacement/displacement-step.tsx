import { displacementOf } from "@shared/rules.ts";
import { Undo2Icon, UserIcon, WrenchIcon } from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { ReasonField } from "@/components/reason-field.tsx";
import { Alert, AlertDescription } from "@/components/ui/alert.tsx";
import { Button } from "@/components/ui/button.tsx";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog.tsx";
import type { Displacement } from "@/displacement/use-displacement.ts";
import { useFormAttempt } from "@/hooks/use-form-attempt.ts";
import type { Booking } from "@/lib/api.ts";
import { formatRange, formatRelative } from "@/lib/format.ts";
import type { TimeRange } from "@/lib/time.ts";

interface DisplacementStepProps extends Displacement {
  itemLabel: string;
  /** With the start the server will use, because it decides what is shortened and what is cancelled. */
  maintenance: TimeRange;
  now: Date;
  initialReason: string;
  isSending: boolean;
  error: ReactNode;
  onBack: () => void;
  /** Receives exactly the ids on screen: the server refuses to displace anything else. */
  onConfirm: (reason: string, displace: string[]) => void;
}

/** The contents of a dialog, so that the form it interrupts can come back in the same one. */
export function DisplacementStep(props: DisplacementStepProps) {
  const { affected, hasChanged, itemLabel, maintenance, now, isSending, error, onBack, onConfirm } = props;
  const [reason, setReason] = useState(props.initialReason);
  const { formRef, showErrors, rejectSubmit } = useFormAttempt();
  const count = affected.length === 1 ? "1 reserva" : `${affected.length} reservas`;
  const isShortened = (booking: Booking) => displacementOf(booking, maintenance.startsAt, now) === "SHORTEN";

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!reason.trim()) return rejectSubmit();
    onConfirm(
      reason,
      affected.map((booking) => booking.id),
    );
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Esta mantención afecta {count}</DialogTitle>
        <DialogDescription>
          {itemLabel}: {formatRange(maintenance)}
        </DialogDescription>
      </DialogHeader>
      {hasChanged && (
        <Alert className="border-warning bg-warning-tint">
          <AlertDescription className="text-warning-foreground">
            La lista cambió mientras confirmabas. Revísala de nuevo.
          </AlertDescription>
        </Alert>
      )}
      <ul aria-label="Reservas afectadas" className="max-h-55 divide-y overflow-auto rounded-lg border">
        {affected.map((booking) => (
          <li key={booking.id} className="flex items-start gap-2.5 px-3 py-2.5 max-md:flex-wrap">
            <UserIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
            <span className="grid min-w-0 flex-1 wrap-anywhere">
              <span>{booking.user.username}</span>
              <span>{formatRange(booking)}</span>
              {booking.reason && <span className="text-muted-foreground">{booking.reason}</span>}
            </span>
            <span className="whitespace-nowrap text-destructive">
              {isShortened(booking) ? `Termina ${formatRelative(maintenance.startsAt, now)}` : "Se cancela"}
            </span>
          </li>
        ))}
      </ul>
      <form ref={formRef} onSubmit={submit} noValidate className="grid gap-4">
        <ReasonField
          required
          autoFocus
          value={reason}
          onChange={setReason}
          hint="Queda en el registro junto con las reservas afectadas."
          error={showErrors && !reason.trim() ? "Escribe el motivo de la mantención." : undefined}
        />
        {error}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onBack}>
            Volver
            <Undo2Icon aria-hidden />
          </Button>
          <Button type="submit" variant="destructive" disabled={isSending}>
            {affected.some(isShortened) ? "Interrumpir" : "Cancelar"} {count} y confirmar
            <WrenchIcon aria-hidden />
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}

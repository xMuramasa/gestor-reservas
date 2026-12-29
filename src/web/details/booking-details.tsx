import { allowedActions, phaseOf } from "@shared/rules.ts";
import { useMutation } from "@tanstack/react-query";
import { LockOpenIcon, SquareIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { DescriptionList } from "@/components/description-list.tsx";
import { ErrorAlert } from "@/components/error-alert.tsx";
import { BookingBadge } from "@/components/status.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog.tsx";
import { CancelReasonForm } from "@/details/cancel-reason-form.tsx";
import { DetailsSurface } from "@/details/details-surface.tsx";
import { defaultExtension, ExtendForm } from "@/details/extend-form.tsx";
import { type Displacement, DisplacementStep } from "@/displacement/displacement-step.tsx";
import type { Booking, Me } from "@/lib/api.ts";
import type { Item } from "@/lib/board.ts";
import { type BookingAction, sendAction } from "@/lib/booking-actions.ts";
import { errorMessage } from "@/lib/errors.ts";
import { formatRange, formatRelative, itemLabel } from "@/lib/format.ts";
import { KIND_TEXT } from "@/lib/labels.ts";

interface BookingDetailsProps {
  booking: Booking;
  item: Item;
  me: Me;
  now: Date;
  /** What opened the details, which appear next to it. */
  anchor: HTMLElement;
  onClose: () => void;
  onDone: (message: string) => void;
}

export function BookingDetails({ booking, item, me, now, anchor, onClose, onDone }: BookingDetailsProps) {
  const [isAskingReason, setIsAskingReason] = useState(false);
  const [newEnd, setNewEnd] = useState(() => defaultExtension(booking, now));
  const [displacement, setDisplacement] = useState<Displacement | null>(null);

  const name = itemLabel(item);
  const text = KIND_TEXT[booking.kind];
  const phase = phaseOf(booking, now);
  const actions = allowedActions(booking, me, now);

  const act = useMutation({
    mutationFn: (action: BookingAction) => sendAction(booking.id, action),
    onSuccess: (_, action) => {
      if (action.type === "cancel") onDone(`${text.noun} cancelada: ${name}, ${formatRange(booking)}`);
      else if (action.type === "extend") {
        onDone(`${name}: mantención extendida hasta ${formatRelative(action.endsAt, now)}`);
      } else onDone(`${name} quedó disponible`);
    },
    onError: ({ code, conflicts }) => {
      if (code === "DISPLACEMENT_REQUIRED") {
        setDisplacement((shown) => ({ affected: conflicts, hasChanged: shown !== null }));
      } else if (code === "OVERLAP") setDisplacement(null);
    },
  });

  function describeError() {
    if (!act.error || act.error.code === "DISPLACEMENT_REQUIRED") return null;
    // Only another maintenance can stop an extension.
    const blocking = act.error.conflicts.find((conflict) => conflict.kind === "MAINTENANCE");
    return blocking ? `Choca con otra mantención: ${formatRange(blocking)}.` : errorMessage(act.error);
  }
  const error = describeError();
  const errorAlert = error && <ErrorAlert title={error} />;

  if (displacement) {
    return (
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent>
          <DisplacementStep
            {...displacement}
            itemLabel={name}
            maintenance={{ startsAt: booking.endsAt, endsAt: newEnd }}
            now={now}
            initialReason={booking.reason ?? ""}
            isSending={act.isPending}
            error={errorAlert}
            onBack={() => {
              setDisplacement(null);
              act.reset();
            }}
            onConfirm={(reason, displace) => act.mutate({ type: "extend", endsAt: newEnd, reason, displace })}
          />
        </DialogContent>
      </Dialog>
    );
  }

  const isOwn = booking.userId === me.id;
  const cancel = () => (isOwn ? act.mutate({ type: "cancel" }) : setIsAskingReason(true));

  return (
    <DetailsSurface
      title={item.name}
      badge={<BookingBadge booking={booking} now={now} />}
      anchor={anchor}
      onClose={onClose}
    >
      <DescriptionList
        entries={[
          ...item.metadata,
          { label: "Quién", value: booking.user.username },
          { label: "Cuándo", value: formatRange(booking) },
          { label: "Motivo", value: booking.reason ?? "Sin motivo" },
        ]}
      />
      {errorAlert}
      {isAskingReason ? (
        <CancelReasonForm
          noun={text.noun.toLowerCase()}
          isSending={act.isPending}
          onBack={() => setIsAskingReason(false)}
          onConfirm={(reason) => act.mutate({ type: "cancel", reason })}
        />
      ) : (
        <>
          {actions.length === 0 && phase !== "ENDED" && (
            <p className="text-muted-foreground">
              {phase === "PENDING_RELEASE"
                ? "El ítem sigue bloqueado. Un administrador debe extender o liberar esta mantención."
                : `Solo ${booking.user.username} o un administrador pueden cambiarla.`}
            </p>
          )}
          {actions.includes("extend") && (
            <ExtendForm
              booking={booking}
              value={newEnd}
              now={now}
              isSending={act.isPending}
              onChange={(value) => {
                setNewEnd(value);
                act.reset();
              }}
              onSubmit={() => act.mutate({ type: "extend", endsAt: newEnd })}
            />
          )}
          {actions.length > 0 && (
            <DialogFooter>
              {actions.includes("cancel") && (
                <Button
                  variant="outline"
                  className="text-destructive hover:border-destructive hover:bg-red-50 hover:text-destructive"
                  disabled={act.isPending}
                  onClick={cancel}
                >
                  Cancelar
                  <XIcon aria-hidden />
                </Button>
              )}
              {actions.includes("finish") && (
                <Button disabled={act.isPending} onClick={() => act.mutate({ type: "finish" })}>
                  {text.finish}
                  <SquareIcon aria-hidden />
                </Button>
              )}
              {actions.includes("release") && (
                <Button disabled={act.isPending} onClick={() => act.mutate({ type: "release" })}>
                  Liberar
                  <LockOpenIcon aria-hidden />
                </Button>
              )}
            </DialogFooter>
          )}
        </>
      )}
    </DetailsSurface>
  );
}

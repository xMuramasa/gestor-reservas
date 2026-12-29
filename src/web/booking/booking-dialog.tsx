import type { CreateReservationInput } from "@shared/schemas.ts";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { BookingForm } from "@/booking/booking-form.tsx";
import { ConflictAlert } from "@/booking/conflict-alert.tsx";
import { ErrorAlert } from "@/components/error-alert.tsx";
import { Dialog, DialogContent } from "@/components/ui/dialog.tsx";
import { type Displacement, DisplacementStep } from "@/displacement/displacement-step.tsx";
import { type Booking, call, client, createIdempotencyKeys, toBooking } from "@/lib/api.ts";
import { suggestSlot } from "@/lib/availability.ts";
import type { Board } from "@/lib/board.ts";
import { type BookingDraft, draftRange, toPayload } from "@/lib/booking-draft.ts";
import { errorMessage } from "@/lib/errors.ts";
import { formatRange, itemLabel } from "@/lib/format.ts";
import { KIND_TEXT } from "@/lib/labels.ts";
import type { TimeRange } from "@/lib/time.ts";

interface BookingDialogProps {
  board: Board;
  now: Date;
  initialDraft: BookingDraft;
  onClose: () => void;
  onBooked: (booking: Booking, message: string) => void;
}

export function BookingDialog({ board, now, initialDraft, onClose, onBooked }: BookingDialogProps) {
  const [draft, setDraft] = useState(initialDraft);
  const [displacement, setDisplacement] = useState<Displacement | null>(null);
  const [keyFor] = useState(createIdempotencyKeys);
  const item = board.items.find(({ id }) => id === draft.itemId);

  const create = useMutation({
    mutationFn: async (payload: CreateReservationInput) => {
      const headers = { "Idempotency-Key": keyFor(payload) };
      return toBooking(await call(client.reservations.$post({ json: payload }, { headers })));
    },
    onSuccess: (booking) => {
      const name = item ? itemLabel(item) : "";
      onBooked(booking, `${KIND_TEXT[booking.kind].noun} creada: ${name}, ${formatRange(booking)}`);
    },
    onError: ({ code, conflicts }) => {
      if (code === "DISPLACEMENT_REQUIRED") {
        setDisplacement((shown) => ({ affected: conflicts, hasChanged: shown !== null }));
      } else if (code === "OVERLAP" || code === "PENDING_RELEASE") {
        // There is nothing left to confirm: the form explains the conflict.
        setDisplacement(null);
      }
    },
  });

  function edit(next: BookingDraft) {
    setDraft(next);
    create.reset();
  }

  const requested = draftRange(draft, now);

  function renderError() {
    if (!create.error || create.error.code === "DISPLACEMENT_REQUIRED") return null;
    const { code, conflicts } = create.error;
    if (!item || (code !== "OVERLAP" && code !== "PENDING_RELEASE")) {
      return <ErrorAlert title={errorMessage(create.error)} />;
    }
    const slot =
      code === "OVERLAP"
        ? suggestSlot({ requested, bookings: item.bookings, conflicts, window: board.window, now })
        : null;
    return (
      <ConflictAlert
        item={item}
        conflict={conflicts[0]}
        isPendingRelease={code === "PENDING_RELEASE"}
        now={now}
        requested={requested}
        slot={slot}
        onUseSlot={(range: TimeRange) => edit({ ...draft, ...range, fromNow: false })}
      />
    );
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        {displacement && item ? (
          <DisplacementStep
            {...displacement}
            itemLabel={itemLabel(item)}
            maintenance={requested}
            now={now}
            initialReason={draft.reason}
            isSending={create.isPending}
            error={renderError()}
            onBack={() => {
              setDisplacement(null);
              create.reset();
            }}
            onConfirm={(reason, displace) => {
              const confirmed = { ...draft, reason };
              setDraft(confirmed);
              create.mutate(toPayload(confirmed, displace));
            }}
          />
        ) : (
          <BookingForm
            items={board.items}
            draft={draft}
            now={now}
            isSending={create.isPending}
            hasConflict={create.error?.code === "OVERLAP"}
            error={renderError()}
            onChange={edit}
            onSubmit={() => create.mutate(toPayload(draft))}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

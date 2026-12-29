import { resolveStart } from "@shared/rules.ts";
import type { CreateReservationInput } from "@shared/schemas.ts";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { BookingForm } from "@/booking/booking-form.tsx";
import { ConflictAlert } from "@/booking/conflict-alert.tsx";
import { ErrorAlert } from "@/components/error-alert.tsx";
import { Dialog, DialogContent } from "@/components/ui/dialog.tsx";
import { DisplacementStep } from "@/displacement/displacement-step.tsx";
import { useDisplacement } from "@/displacement/use-displacement.ts";
import { type Booking, call, client, toBooking } from "@/lib/api.ts";
import { suggestSlot } from "@/lib/availability.ts";
import type { Board } from "@/lib/board.ts";
import { type BookingDraft, draftRange, toPayload } from "@/lib/booking-draft.ts";
import { errorMessage } from "@/lib/errors.ts";
import { formatRange, itemLabel } from "@/lib/format.ts";
import { createIdempotencyKeys } from "@/lib/idempotency.ts";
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
  const { displacement, readError, clear } = useDisplacement();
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
    onError: readError,
  });

  function edit(next: BookingDraft) {
    setDraft(next);
    create.reset();
  }

  const requested = draftRange(draft, now);
  // The form shows whole minutes, but the server starts a booking of the current minute at this very second.
  const effectiveStart = resolveStart(requested.startsAt, now) ?? requested.startsAt;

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
            maintenance={{ ...requested, startsAt: effectiveStart }}
            now={now}
            initialReason={draft.reason}
            isSending={create.isPending}
            error={renderError()}
            onBack={() => {
              clear();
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

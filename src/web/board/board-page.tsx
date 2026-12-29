import { overlaps } from "@shared/rules.ts";
import { PackageIcon, PlusIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { BoardSkeleton } from "@/board/board-skeleton.tsx";
import { BoardToolbar } from "@/board/board-toolbar.tsx";
import { Gantt } from "@/board/gantt.tsx";
import { ItemCards } from "@/board/item-cards.tsx";
import { Legend } from "@/board/legend.tsx";
import { PendingAlerts } from "@/board/pending-alerts.tsx";
import { BookingDialog } from "@/booking/booking-dialog.tsx";
import { EmptyState } from "@/components/empty-state.tsx";
import { LoadError } from "@/components/load-error.tsx";
import { Button } from "@/components/ui/button.tsx";
import { BookingDetails } from "@/details/booking-details.tsx";
import { useBoard, useServerNow } from "@/hooks/use-board.ts";
import { useIsPhone } from "@/hooks/use-is-phone.ts";
import { goTo } from "@/hooks/use-view.ts";
import { AddItemDialog } from "@/items/add-item-dialog.tsx";
import type { Booking, Me } from "@/lib/api.ts";
import type { Item } from "@/lib/board.ts";
import { type BookingDraft, draftAt, nextFreeDraft } from "@/lib/booking-draft.ts";
import { formatTime } from "@/lib/format.ts";
import { buildScale } from "@/lib/timescale.ts";
import { cn } from "@/lib/utils.ts";
import { type View, windowOf } from "@/lib/view.ts";

type OpenDialog =
  | { type: "add-item" }
  | { type: "booking"; draft: BookingDraft }
  | { type: "details"; bookingId: string; anchor: HTMLElement };

interface BoardPageProps {
  me: Me;
  view: Extract<View, { page: "board" }>;
}

export function BoardPage({ me, view }: BoardPageProps) {
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const isPhone = useIsPhone();
  const range = windowOf(view.span, view.date ?? new Date());
  const { data: board, isPlaceholderData, error, refetch } = useBoard(range);
  const now = useServerNow(board);

  // A dialog gives the focus back to what opened it, but a cancelled booking is no longer there.
  useEffect(() => {
    if (!dialog && document.activeElement === document.body) titleRef.current?.focus();
  }, [dialog]);

  const close = () => setDialog(null);
  const finish = (message: string) => {
    close();
    toast.success(message);
  };
  const showBooked = (booking: Booking, message: string) => {
    if (!overlaps(booking, range)) {
      goTo({ ...view, date: booking.startsAt });
    }
    finish(message);
  };
  const book = (draft: BookingDraft) => setDialog({ type: "booking", draft });
  const openDetails = (booking: Booking, anchor: HTMLElement) =>
    setDialog({ type: "details", bookingId: booking.id, anchor });

  const items = board?.items ?? [];
  const scale =
    board &&
    buildScale(
      board.window,
      items.flatMap((item) => item.bookings),
      now,
    );
  // Looked up on every render, so the details follow what other people do to the booking.
  const openedBooking =
    dialog?.type === "details"
      ? items.flatMap((item) => item.bookings).find((booking) => booking.id === dialog.bookingId)
      : undefined;
  const openedItem = items.find((item) => item.id === openedBooking?.resourceId);

  return (
    <>
      <BoardToolbar
        titleRef={titleRef}
        view={view}
        range={range}
        canBook={items.length > 0}
        onAddItem={() => setDialog({ type: "add-item" })}
        onBook={() => book(draftAt("", now, now))}
      />
      {!board && error && (
        <LoadError title="No pudimos cargar el tablero" error={error} onRetry={() => refetch()} />
      )}
      {!board && !error && <BoardSkeleton />}
      {board && error && (
        <p role="status" className="mb-3 text-muted-foreground">
          No pudimos actualizar el tablero. Ves lo que había a las {formatTime(board.serverNow)}.
        </p>
      )}
      {board && items.length === 0 && (
        <EmptyState
          icon={PackageIcon}
          title="Todavía no hay ítems"
          description="Agrega el primer notebook, teléfono, vehículo o sala. Cada ítem tendrá su propia fila para reservar sin choques."
        >
          <Button onClick={() => setDialog({ type: "add-item" })}>
            Agregar ítem
            <PlusIcon aria-hidden />
          </Button>
        </EmptyState>
      )}
      {scale && items.length > 0 && (
        // While another day loads, the previous one stays in place but cannot be used.
        <div
          inert={isPlaceholderData}
          className={cn("transition-opacity", isPlaceholderData && "opacity-50")}
        >
          <PendingAlerts items={items} now={now} isAdmin={me.role === "ADMIN"} onResolve={openDetails} />
          {isPhone ? (
            <ItemCards
              items={items}
              scale={scale}
              now={now}
              onOpen={openDetails}
              onBook={(item: Item) => book(nextFreeDraft(item, now))}
            />
          ) : (
            <Gantt
              items={items}
              scale={scale}
              now={now}
              onOpen={openDetails}
              onBook={(item, startsAt, limit) => book(draftAt(item.id, startsAt, now, limit))}
            />
          )}
          <Legend />
        </div>
      )}

      {dialog?.type === "add-item" && <AddItemDialog items={items} onClose={close} onAdded={finish} />}
      {dialog?.type === "booking" && board && (
        <BookingDialog
          board={board}
          now={now}
          initialDraft={dialog.draft}
          onClose={close}
          onBooked={showBooked}
        />
      )}
      {dialog?.type === "details" && openedItem && openedBooking && (
        <BookingDetails
          key={openedBooking.id}
          booking={openedBooking}
          item={openedItem}
          me={me}
          now={now}
          anchor={dialog.anchor}
          onClose={close}
          onDone={finish}
        />
      )}
    </>
  );
}

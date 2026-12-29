import { ArrowRightIcon, TriangleAlertIcon } from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import type { Booking } from "@/lib/api.ts";
import { type Item, itemStatus } from "@/lib/board.ts";
import { formatDateTime, formatTime, itemLabel } from "@/lib/format.ts";
import { isSameDay } from "@/lib/time.ts";

interface PendingAlertsProps {
  items: Item[];
  now: Date;
  isAdmin: boolean;
  onResolve: (booking: Booking, anchor: HTMLElement) => void;
}

/** A plain div and not Alert: that one is role="alert", and this is on screen from the start. */
export function PendingAlerts({ items, now, isAdmin, onResolve }: PendingAlertsProps) {
  return items.map((item) => {
    const { state, current } = itemStatus(item, now);
    if (state !== "PENDING_RELEASE" || !current) return null;
    const { endsAt } = current;
    return (
      <div
        key={item.id}
        className="mb-3 flex items-center gap-2.5 rounded-lg border border-warning bg-warning-tint px-3 py-2.5 text-warning-foreground max-md:flex-wrap"
      >
        <TriangleAlertIcon aria-hidden className="size-5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold wrap-anywhere">{itemLabel(item)}: pendiente de liberación</p>
          <p>
            La mantención terminó{" "}
            {isSameDay(endsAt, now) ? `hoy a las ${formatTime(endsAt)}` : `el ${formatDateTime(endsAt)}`}.{" "}
            {isAdmin
              ? "Sigue bloqueado hasta que lo extiendas o lo liberes."
              : "Sigue bloqueado hasta que un administrador lo libere."}
          </p>
        </div>
        {isAdmin && (
          <Button
            variant="outline"
            aria-label={`Resolver ${itemLabel(item)}`}
            className="text-foreground max-md:w-full"
            onClick={(event) => onResolve(current, event.currentTarget)}
          >
            Resolver
            <ArrowRightIcon aria-hidden />
          </Button>
        )}
      </div>
    );
  });
}

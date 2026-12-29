import { phaseOf } from "@shared/rules.ts";
import { ChevronRightIcon, TriangleAlertIcon } from "lucide-react";
import { KIND_ICON } from "@/components/status.tsx";
import type { Booking } from "@/lib/api.ts";
import { formatRange, formatRelative } from "@/lib/format.ts";
import { KIND_TEXT, PHASE_TEXT } from "@/lib/labels.ts";
import type { Segment } from "@/lib/segments.ts";
import { percent, placeRange, type TimeScale } from "@/lib/timescale.ts";
import { cn } from "@/lib/utils.ts";

interface BookingBarProps {
  segment: Segment;
  scale: TimeScale;
  now: Date;
  itemLabel: string;
  onOpen: (booking: Booking, anchor: HTMLElement) => void;
}

export function BookingBar({ segment, scale, now, itemLabel, onOpen }: BookingBarProps) {
  const place = placeRange(segment, scale);
  if (!place) return null;

  const { booking, tone, startsAt, endsAt } = segment;
  const phase = phaseOf(booking, now);
  const isPending = tone === "tone-pending";
  const Icon = isPending ? TriangleAlertIcon : KIND_ICON[booking.kind];
  const title = isPending ? PHASE_TEXT.PENDING_RELEASE : booking.user.username;
  const detail = isPending ? `venció ${formatRelative(booking.endsAt, now)}` : booking.reason;
  const continues = endsAt > scale.window.endsAt;
  const description = `${KIND_TEXT[booking.kind].noun} de ${booking.user.username}, ${itemLabel}, ${formatRange(booking)}, ${PHASE_TEXT[phase].toLowerCase()}`;
  return (
    <button
      type="button"
      aria-label={description}
      title={description}
      // The overdue part next to it opens the same details.
      tabIndex={phase === "PENDING_RELEASE" && !isPending ? -1 : undefined}
      onClick={(event) => onOpen(booking, event.currentTarget)}
      className={cn(
        "@container absolute inset-y-2.5 z-2 min-w-[7px] overflow-hidden rounded-md border text-left outline-none hover:shadow-md focus-visible:z-3 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        tone,
        isPending && "border-2",
        startsAt < scale.window.startsAt && "rounded-l-none border-l-0",
        continues && "rounded-r-none border-r-0",
      )}
      // A pixel on each side keeps consecutive bookings apart.
      style={{ left: `calc(${percent(place.left)} + 1px)`, width: `calc(${percent(place.width)} - 2px)` }}
    >
      <span className="flex h-full items-center gap-1.5 px-2 text-[13px] whitespace-nowrap @max-[58px]:justify-center @max-[58px]:px-0">
        <Icon aria-hidden className="size-3.5 shrink-0 @max-[15px]:hidden" />
        <span className="min-w-0 flex-1 truncate @max-[58px]:hidden">
          <span className={cn((phase === "RUNNING" || isPending) && "font-semibold")}>{title}</span>
          {detail && ` · ${detail}`}
        </span>
        {continues && <ChevronRightIcon aria-hidden className="size-3.5 shrink-0 @max-[58px]:hidden" />}
      </span>
    </button>
  );
}

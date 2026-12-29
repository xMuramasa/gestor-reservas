import { type CSSProperties, Fragment } from "react";
import { BookingBar } from "@/board/booking-bar.tsx";
import { FreeGap } from "@/board/free-gap.tsx";
import { ItemState } from "@/components/item-state.tsx";
import type { Booking } from "@/lib/api.ts";
import { freeGaps } from "@/lib/availability.ts";
import { groupByCategory, type Item, itemStatus } from "@/lib/board.ts";
import { formatDay, formatTime, itemLabel, itemSummary } from "@/lib/format.ts";
import { segmentsOf } from "@/lib/segments.ts";
import { isSameDay } from "@/lib/time.ts";
import { columnsOf, percent, positionOf, type TimeScale } from "@/lib/timescale.ts";
import { cn } from "@/lib/utils.ts";

const ROW = "grid grid-cols-[var(--label-width)_minmax(0,1fr)]";
const LABEL = "sticky left-0 z-4 flex min-w-0 flex-col justify-center gap-0.5 border-r bg-background px-3";

interface GanttProps {
  items: Item[];
  scale: TimeScale;
  now: Date;
  onOpen: (booking: Booking, anchor: HTMLElement) => void;
  /** `limit` is where the free gap ends. */
  onBook: (item: Item, startsAt: Date, limit: Date) => void;
}

export function Gantt({ items, scale, now, onOpen, onBook }: GanttProps) {
  const columns = columnsOf(scale);
  const isNowVisible = now >= scale.window.startsAt && now < scale.window.endsAt;
  const nowPosition = positionOf(now, scale);
  return (
    <section aria-label="Calendario por ítem" className="overflow-x-auto rounded-lg border">
      <div
        className="relative isolate min-w-[900px] [--label-width:248px] max-[1080px]:[--label-width:208px]"
        style={{ "--columns": columns.length, "--now": nowPosition } as CSSProperties}
      >
        <div className={cn(ROW, "h-12")}>
          <div className={cn(LABEL, "text-muted-foreground")}>Ítem</div>
          <div className="time-grid relative grid grid-cols-[repeat(var(--columns),minmax(0,1fr))] text-xs text-muted-foreground">
            {columns.map((column) => {
              const isToday = scale.days > 1 && isSameDay(column, now);
              return (
                <span
                  key={column.getTime()}
                  aria-current={isToday ? "date" : undefined}
                  className={cn("pt-1.5 pl-1.5 whitespace-nowrap", isToday && "font-semibold text-primary")}
                >
                  {scale.days > 1 ? formatDay(column) : formatTime(column)}
                </span>
              );
            })}
            {isNowVisible && (
              <span
                className="absolute bottom-0 -translate-x-1/2 rounded-t bg-foreground px-1.5 leading-4.5 font-semibold text-background"
                style={{ left: percent(nowPosition) }}
              >
                {formatTime(now)}
              </span>
            )}
          </div>
        </div>

        {groupByCategory(items).map((group) => (
          <Fragment key={group.category}>
            <div className="flex h-6.5 items-center border-t bg-muted text-xs text-neutral-600">
              <h2 className="sticky left-0 px-3">{group.category}</h2>
            </div>
            {group.items.map((item) => (
              <GanttRow
                key={item.id}
                item={item}
                scale={scale}
                now={now}
                onOpen={onOpen}
                onBook={(startsAt, limit) => onBook(item, startsAt, limit)}
              />
            ))}
          </Fragment>
        ))}

        {isNowVisible && (
          <div className="pointer-events-none absolute top-12 bottom-0 left-[calc(var(--label-width)+(100%-var(--label-width))*var(--now))] z-1 -ml-px w-0.5 bg-foreground" />
        )}
      </div>
    </section>
  );
}

interface GanttRowProps extends Pick<GanttProps, "scale" | "now" | "onOpen"> {
  item: Item;
  onBook: (startsAt: Date, limit: Date) => void;
}

function GanttRow({ item, scale, now, onOpen, onBook }: GanttRowProps) {
  const status = itemStatus(item, now);
  const label = itemLabel(item);
  const summary = itemSummary(item);
  const pendingBackground = status.state === "PENDING_RELEASE" && "bg-amber-50";
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is for form fields.
    <div role="group" aria-label={label} className={cn(ROW, "h-19 border-t pointer-coarse:h-20")}>
      <div className={cn(LABEL, pendingBackground)}>
        <h3 title={item.name} className="truncate font-semibold">
          {item.name}
        </h3>
        {summary && (
          <p title={summary} className="truncate text-xs text-muted-foreground">
            {summary}
          </p>
        )}
        <ItemState status={status} now={now} className="whitespace-nowrap" />
      </div>
      <div className={cn("time-grid relative", pendingBackground)}>
        <div
          className="pointer-events-none absolute inset-y-0 left-0 bg-black/[0.025]"
          style={{ width: percent(positionOf(now, scale)) }}
        />
        {freeGaps(item.bookings, scale.window, now).map((gap) => (
          <FreeGap
            key={gap.endsAt.getTime()}
            gap={gap}
            scale={scale}
            itemLabel={label}
            onBook={(startsAt) => onBook(startsAt, gap.endsAt)}
          />
        ))}
        {segmentsOf(item.bookings, now).map((segment) => (
          <BookingBar
            key={segment.booking.id + segment.tone}
            segment={segment}
            scale={scale}
            now={now}
            itemLabel={label}
            onOpen={onOpen}
          />
        ))}
      </div>
    </div>
  );
}

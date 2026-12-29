import { phaseOf } from "@shared/rules.ts";
import { ChevronRightIcon, PlusIcon, TriangleAlertIcon } from "lucide-react";
import { type CSSProperties, Fragment } from "react";
import { ItemState } from "@/components/item-state.tsx";
import { KIND_ICON } from "@/components/status.tsx";
import { Button } from "@/components/ui/button.tsx";
import type { Booking } from "@/lib/api.ts";
import { groupByCategory, type Item, itemStatus } from "@/lib/board.ts";
import {
  formatRange,
  formatRelative,
  formatTime,
  formatTimes,
  formatWeekday,
  itemLabel,
  itemSummary,
} from "@/lib/format.ts";
import { PHASE_TEXT } from "@/lib/labels.ts";
import { segmentsOf } from "@/lib/segments.ts";
import { isSameDay } from "@/lib/time.ts";
import { columnsOf, percent, placeRange, positionOf, type TimeScale } from "@/lib/timescale.ts";
import { cn } from "@/lib/utils.ts";

const ROW = "flex min-h-12 w-full items-center gap-2.5 border-t px-3 py-1.5 text-left";

interface ItemCardsProps {
  items: Item[];
  scale: TimeScale;
  now: Date;
  onOpen: (booking: Booking, anchor: HTMLElement) => void;
  onBook: (item: Item) => void;
}

/** The phone's board: a card per item instead of a row. */
export function ItemCards({ items, onBook, ...shared }: ItemCardsProps) {
  return groupByCategory(items).map((group) => (
    <Fragment key={group.category}>
      <h2 className="mt-5 mb-2 text-neutral-600 first-of-type:mt-0">{group.category}</h2>
      {group.items.map((item) => (
        <ItemCard key={item.id} item={item} onBook={() => onBook(item)} {...shared} />
      ))}
    </Fragment>
  ));
}

interface ItemCardProps extends Pick<ItemCardsProps, "scale" | "now" | "onOpen"> {
  item: Item;
  onBook: () => void;
}

function ItemCard({ item, scale, now, onOpen, onBook }: ItemCardProps) {
  const status = itemStatus(item, now);
  const { state, current, next } = status;
  const summary = itemSummary(item);
  const label = itemLabel(item);
  const visible = new Set(
    segmentsOf(item.bookings, now)
      .filter((segment) => placeRange(segment, scale))
      .map((segment) => segment.booking),
  );
  const others = [...visible].filter((booking) => booking !== current && booking !== next);
  const isPending = state === "PENDING_RELEASE";
  const row = (booking: Booking, caption: string) => (
    <BookingRow key={booking.id} booking={booking} caption={caption} now={now} onOpen={onOpen} />
  );
  return (
    <article
      aria-label={label}
      className={cn("mb-2.5 overflow-hidden rounded-lg border", isPending && "border-warning bg-amber-50")}
    >
      <div className="flex items-center gap-2 px-3 pt-3 pb-2.5">
        <div className="grid min-w-0 flex-1 gap-1">
          <h3 className="text-base leading-tight font-semibold wrap-anywhere">{item.name}</h3>
          {summary && <p className="text-[13px] text-muted-foreground wrap-anywhere">{summary}</p>}
          <ItemState status={status} now={now} className="flex-wrap text-[13px]" />
        </div>
        {!isPending && (
          <Button variant="outline" size="icon" aria-label={`Reservar ${label}`} onClick={onBook}>
            <PlusIcon aria-hidden />
          </Button>
        )}
      </div>
      <TimeStrip bookings={item.bookings} description={[...visible]} scale={scale} now={now} />
      {current && row(current, isPending ? "Mantención vencida" : "Ahora")}
      {next ? (
        row(next, "Próxima")
      ) : (
        <p className={cn(ROW, "text-muted-foreground")}>Sin próximas reservas</p>
      )}
      {others.length > 0 && (
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between border-t px-3 text-neutral-600 [&::-webkit-details-marker]:hidden">
            {others.length === 1 ? "1 reserva más" : `${others.length} reservas más`}
            <ChevronRightIcon aria-hidden className="size-4 group-open:rotate-90" />
          </summary>
          {others.map((booking) => row(booking, PHASE_TEXT[phaseOf(booking, now)]))}
        </details>
      )}
    </article>
  );
}

interface BookingRowProps extends Pick<ItemCardsProps, "now" | "onOpen"> {
  booking: Booking;
  caption: string;
}

function BookingRow({ booking, caption, now, onOpen }: BookingRowProps) {
  const phase = phaseOf(booking, now);
  const Icon = phase === "PENDING_RELEASE" ? TriangleAlertIcon : KIND_ICON[booking.kind];
  let when = formatRange(booking);
  if (isSameDay(booking.startsAt, now) && isSameDay(booking.endsAt, now)) when = formatTimes(booking);
  if (phase === "RUNNING") when = `hasta ${formatRelative(booking.endsAt, now)}`;
  if (phase === "PENDING_RELEASE") when = `venció ${formatRelative(booking.endsAt, now)}`;
  return (
    <button
      type="button"
      className={cn(
        ROW,
        "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:bg-accent",
      )}
      onClick={(event) => onOpen(booking, event.currentTarget)}
    >
      <Icon aria-hidden className="size-4 shrink-0" />
      <span className="grid min-w-0 flex-1">
        <small className="text-xs text-muted-foreground">{caption}</small>
        <span className="wrap-anywhere">
          {booking.user.username}, {when}
        </span>
      </span>
      <ChevronRightIcon aria-hidden className="size-4 shrink-0" />
    </button>
  );
}

interface TimeStripProps extends Pick<ItemCardsProps, "scale" | "now"> {
  bookings: Booking[];
  /** The bookings a screen reader hears, because the strip itself is a picture. */
  description: Booking[];
}

function TimeStrip({ bookings, description, scale, now }: TimeStripProps) {
  const columns = columnsOf(scale);
  const isWeek = scale.days > 1;
  const isNowVisible = now >= scale.window.startsAt && now < scale.window.endsAt;
  const middle = columns[Math.floor(columns.length / 2)];
  return (
    <>
      <div
        role="img"
        aria-label={description.map(formatRange).join("; ") || "Sin reservas en este período"}
        className="time-grid relative mx-3 h-4 rounded bg-muted [--grid-line:#d4d4d4]"
        style={{ "--columns": columns.length } as CSSProperties}
      >
        {segmentsOf(bookings, now).map((segment) => {
          const place = placeRange(segment, scale);
          return (
            place && (
              <span
                key={segment.booking.id + segment.tone}
                className={cn("absolute inset-y-0 min-w-1 rounded-[3px] border", segment.tone)}
                style={{ left: percent(place.left), width: percent(place.width) }}
              />
            )
          );
        })}
        {isNowVisible && (
          <span
            className="absolute -inset-y-[3px] -ml-px w-0.5 bg-foreground ring-1 ring-white"
            style={{ left: percent(positionOf(now, scale)) }}
          />
        )}
      </div>
      <div
        aria-hidden
        className={cn(
          "mx-3 mt-1 mb-2 text-xs text-muted-foreground",
          isWeek ? "grid grid-cols-7" : "flex justify-between",
        )}
      >
        {isWeek ? (
          columns.map((day) => (
            <span key={day.getTime()} className={cn(isSameDay(day, now) && "font-semibold text-primary")}>
              {formatWeekday(day)}
            </span>
          ))
        ) : (
          <>
            <span>{columns[0] && formatTime(columns[0])}</span>
            <span>{middle && formatTime(middle)}</span>
            <span>{String(scale.lastHour).padStart(2, "0")}:00</span>
          </>
        )}
      </div>
    </>
  );
}

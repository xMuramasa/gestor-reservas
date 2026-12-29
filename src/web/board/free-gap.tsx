import { PlusIcon } from "lucide-react";
import { type MouseEvent, useState } from "react";
import { formatDateTime, formatTime } from "@/lib/format.ts";
import { latest, type TimeRange } from "@/lib/time.ts";
import { firstVisible, percent, placeRange, positionOf, type TimeScale, timeAt } from "@/lib/timescale.ts";

interface FreeGapProps {
  gap: TimeRange;
  scale: TimeScale;
  itemLabel: string;
  onBook: (startsAt: Date) => void;
}

/** Free time in a row. The pointer picks the moment, and the keyboard takes the beginning. */
export function FreeGap({ gap, scale, itemLabel, onBook }: FreeGapProps) {
  const [pointed, setPointed] = useState<Date | null>(null);
  const opening = firstVisible(gap.startsAt, scale);
  const place = placeRange({ startsAt: opening, endsAt: gap.endsAt }, scale);
  if (!place) return null;

  const { left, width } = place;
  const timeUnderPointer = (event: MouseEvent<HTMLButtonElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const position = left + ((event.clientX - box.left) / box.width) * width;
    return latest(opening, timeAt(position, scale, scale.days === 1 ? 30 : 60));
  };
  const start = pointed ? latest(opening, pointed) : opening;
  const oneHour = scale.days === 1 ? 1 / (scale.lastHour - scale.firstHour) / width : 0;

  return (
    <button
      type="button"
      aria-label={`Reservar ${itemLabel} desde ${formatDateTime(opening)}`}
      className="group absolute inset-y-0 z-1 overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      style={{ left: percent(left), width: percent(width) }}
      onPointerMove={(event) => setPointed(timeUnderPointer(event))}
      onPointerLeave={() => setPointed(null)}
      // `detail` counts the clicks of a pointer: it is 0 when the click comes from the keyboard.
      onClick={(event) => onBook(event.detail === 0 ? opening : timeUnderPointer(event))}
    >
      <span
        className="pointer-events-none absolute inset-y-2.5 flex min-w-16 items-center gap-1 rounded-md border border-dashed border-primary bg-background px-1.5 text-xs whitespace-nowrap text-primary opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
        style={{ left: percent((positionOf(start, scale) - left) / width), width: percent(oneHour) }}
      >
        <PlusIcon aria-hidden className="size-3.5" />
        {formatTime(start)}
      </span>
    </button>
  );
}

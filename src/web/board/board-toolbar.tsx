import {
  CalendarDaysIcon,
  CalendarIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  Columns3Icon,
  PackageIcon,
  PlusIcon,
} from "lucide-react";
import type { Ref } from "react";
import { Segmented } from "@/components/segmented.tsx";
import { Button } from "@/components/ui/button.tsx";
import { goTo } from "@/hooks/use-view.ts";
import { formatDay } from "@/lib/format.ts";
import { addDays, type TimeRange } from "@/lib/time.ts";
import { cn } from "@/lib/utils.ts";
import type { Span, View } from "@/lib/view.ts";

const SPAN_OPTIONS = [
  { value: "day" as const, label: "Día", icon: CalendarIcon },
  { value: "week" as const, label: "Semana", icon: Columns3Icon },
];

interface BoardToolbarProps {
  titleRef: Ref<HTMLHeadingElement>;
  view: Extract<View, { page: "board" }>;
  range: TimeRange;
  canBook: boolean;
  onAddItem: () => void;
  onBook: () => void;
}

export function BoardToolbar({ titleRef, view, range, canBook, onAddItem, onBook }: BoardToolbarProps) {
  const isWeek = view.span === "week";
  const { startsAt, endsAt } = range;
  const previous = isWeek ? "Semana anterior" : "Día anterior";
  const next = isWeek ? "Semana siguiente" : "Día siguiente";
  const goToDate = (date: Date | null) => goTo({ ...view, date });
  return (
    <div className="mb-4 flex items-center gap-3 max-lg:flex-wrap max-md:gap-x-2">
      <h1
        ref={titleRef}
        tabIndex={-1}
        aria-live="polite"
        className={cn(
          "mr-auto text-xl font-semibold tracking-tight whitespace-nowrap outline-none max-md:text-lg",
          isWeek && "max-md:w-full",
        )}
      >
        {isWeek ? `${formatDay(startsAt)} al ${formatDay(addDays(endsAt, -1))}` : formatDay(startsAt)}
      </h1>
      <div className="flex gap-1">
        <Button
          variant="outline"
          size="icon"
          aria-label={previous}
          title={previous}
          onClick={() => goToDate(addDays(startsAt, isWeek ? -7 : -1))}
        >
          <ChevronLeftIcon aria-hidden />
        </Button>
        <Button variant="outline" onClick={() => goToDate(null)}>
          Hoy
          <CalendarDaysIcon aria-hidden />
        </Button>
        <Button variant="outline" size="icon" aria-label={next} title={next} onClick={() => goToDate(endsAt)}>
          <ChevronRightIcon aria-hidden />
        </Button>
      </div>
      <Segmented<Span>
        label="Vista"
        value={view.span}
        options={SPAN_OPTIONS}
        onChange={(span) => goTo({ ...view, span })}
        className="max-md:w-full"
      />
      <div className="flex gap-2 max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-10 max-md:border-t max-md:bg-background max-md:px-4 max-md:pt-2.5 max-md:pb-[calc(0.625rem+env(safe-area-inset-bottom))] max-md:*:flex-1">
        <Button variant="outline" onClick={onAddItem}>
          Agregar ítem
          <PackageIcon aria-hidden />
        </Button>
        <Button onClick={onBook} disabled={!canBook}>
          Reservar
          <PlusIcon aria-hidden />
        </Button>
      </div>
    </div>
  );
}

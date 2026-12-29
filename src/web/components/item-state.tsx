import { StateBadge } from "@/components/status.tsx";
import type { ItemStatus } from "@/lib/board.ts";
import { formatDateTime, formatDay, formatTime } from "@/lib/format.ts";
import { isSameDay } from "@/lib/time.ts";
import { cn } from "@/lib/utils.ts";

interface ItemStateProps {
  status: ItemStatus;
  now: Date;
  className?: string;
}

/** The badge, and until when it holds. Only the day when it is not today, because the board's column is narrow. */
export function ItemState({ status: { state, current, next }, now, className }: ItemStateProps) {
  let until: Date | null = null;
  if (state === "AVAILABLE" && next && isSameDay(next.startsAt, now)) until = next.startsAt;
  if (current && state !== "PENDING_RELEASE") until = current.endsAt;
  return (
    <div className={cn("flex items-center gap-1.5 text-xs", className)}>
      <StateBadge state={state} />
      {until && (
        <span title={formatDateTime(until)} className="truncate text-muted-foreground">
          hasta {isSameDay(until, now) ? formatTime(until) : formatDay(until)}
        </span>
      )}
    </div>
  );
}

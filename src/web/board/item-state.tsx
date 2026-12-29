import { StateBadge } from "@/components/status.tsx";
import type { ItemStatus } from "@/lib/board.ts";
import { formatRelative, formatTime } from "@/lib/format.ts";
import { isSameDay } from "@/lib/time.ts";
import { cn } from "@/lib/utils.ts";

interface ItemStateProps {
  status: ItemStatus;
  now: Date;
  className?: string;
}

/** The badge, and until when it holds. */
export function ItemState({ status: { state, current, next }, now, className }: ItemStateProps) {
  let until = "";
  if (state === "AVAILABLE" && next && isSameDay(next.startsAt, now)) until = formatTime(next.startsAt);
  if (current && state !== "PENDING_RELEASE") until = formatRelative(current.endsAt, now);
  return (
    <div className={cn("flex items-center gap-1.5 text-xs", className)}>
      <StateBadge state={state} />
      {until && <span className="text-muted-foreground">hasta {until}</span>}
    </div>
  );
}

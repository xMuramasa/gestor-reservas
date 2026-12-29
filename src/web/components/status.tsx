import { type ItemState, type Kind, phaseOf } from "@shared/rules.ts";
import { CircleCheckIcon, type LucideIcon, TriangleAlertIcon, UserIcon, WrenchIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge.tsx";
import type { Booking } from "@/lib/api.ts";
import { KIND_TEXT, PHASE_TEXT, STATE_TEXT } from "@/lib/labels.ts";
import { cn } from "@/lib/utils.ts";

export const KIND_ICON: Record<Kind, LucideIcon> = { USAGE: UserIcon, MAINTENANCE: WrenchIcon };

const STATE_STYLE: Record<ItemState, { icon: LucideIcon; className: string }> = {
  AVAILABLE: { icon: CircleCheckIcon, className: "border-input bg-background text-foreground" },
  IN_USE: { icon: KIND_ICON.USAGE, className: "bg-primary" },
  IN_MAINTENANCE: { icon: KIND_ICON.MAINTENANCE, className: "bg-neutral-700" },
  PENDING_RELEASE: { icon: TriangleAlertIcon, className: "bg-warning font-semibold" },
};

export function StateBadge({ state, text = STATE_TEXT[state] }: { state: ItemState; text?: string }) {
  const { icon: Icon, className } = STATE_STYLE[state];
  return (
    <Badge className={cn("rounded-md font-normal", className)}>
      <Icon aria-hidden />
      {text}
    </Badge>
  );
}

export function BookingBadge({ booking, now }: { booking: Booking; now: Date }) {
  const phase = phaseOf(booking, now);
  const text = KIND_TEXT[booking.kind];
  if (phase === "PENDING_RELEASE") return <StateBadge state="PENDING_RELEASE" />;
  if (phase === "RUNNING") {
    const state = booking.kind === "USAGE" ? "IN_USE" : "IN_MAINTENANCE";
    return <StateBadge state={state} text={`${text.name} en curso`} />;
  }
  const Icon = KIND_ICON[booking.kind];
  return (
    <Badge variant="outline" className="rounded-md border-input font-normal">
      <Icon aria-hidden />
      {text.noun} {PHASE_TEXT[phase].toLowerCase()}
    </Badge>
  );
}

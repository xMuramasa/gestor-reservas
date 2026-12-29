import { TriangleAlertIcon } from "lucide-react";
import { KIND_ICON } from "@/components/status.tsx";
import type { Tone } from "@/lib/segments.ts";
import { cn } from "@/lib/utils.ts";

const ENTRIES: { tone: Tone; icon: typeof TriangleAlertIcon; text: string }[] = [
  { tone: "tone-usage", icon: KIND_ICON.USAGE, text: "Uso" },
  { tone: "tone-usage-running", icon: KIND_ICON.USAGE, text: "Uso en curso" },
  { tone: "tone-maintenance", icon: KIND_ICON.MAINTENANCE, text: "Mantención" },
  { tone: "tone-maintenance-running", icon: KIND_ICON.MAINTENANCE, text: "Mantención en curso" },
  { tone: "tone-pending", icon: TriangleAlertIcon, text: "Pendiente de liberación" },
];

export function Legend() {
  return (
    <ul
      aria-label="Leyenda"
      className="mt-3 flex flex-wrap gap-x-4.5 gap-y-1.5 text-xs text-muted-foreground *:flex *:items-center *:gap-1.5"
    >
      {ENTRIES.map(({ tone, icon: Icon, text }) => (
        <li key={tone}>
          <span className={cn("grid h-4.5 w-6.5 place-items-center rounded border", tone)}>
            <Icon aria-hidden className="size-3" />
          </span>
          {text}
        </li>
      ))}
      <li>
        <span className="h-4.5 w-0.5 bg-foreground" />
        Ahora
      </li>
    </ul>
  );
}

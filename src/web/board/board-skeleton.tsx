import { Skeleton } from "@/components/ui/skeleton.tsx";
import { percent } from "@/lib/timescale.ts";

/** Start and width of each placeholder bar. */
const BARS = [
  [0, 0.34],
  [0.07, 0.52],
  [0.14, 0.2],
  [0.21, 0.44],
  [0.05, 0.28],
  [0.12, 0.38],
] as const;

export function BoardSkeleton() {
  return (
    <div role="status">
      <span className="sr-only">Cargando el tablero</span>
      <div aria-hidden className="divide-y overflow-hidden rounded-lg border">
        {BARS.map(([left, width]) => (
          <div key={left} className="flex h-18 items-center gap-6 px-3 max-md:h-28">
            <Skeleton className="h-4 w-45 shrink-0 max-md:w-30" />
            <div className="flex-1">
              <Skeleton className="h-4" style={{ marginLeft: percent(left), width: percent(width) }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

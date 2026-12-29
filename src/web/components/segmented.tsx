import type { LucideIcon } from "lucide-react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group.tsx";
import { cn } from "@/lib/utils.ts";

interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: string; icon: LucideIcon }[];
  onChange: (value: T) => void;
  className?: string;
}

/** One choice out of a few: the view, the kind of booking and the log filter share this shape. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: SegmentedProps<T>) {
  return (
    <ToggleGroup
      type="single"
      aria-label={label}
      value={value}
      // Radix sends an empty value when the active option is pressed again.
      onValueChange={(next) => next && onChange(next as T)}
      spacing={0.5}
      className={cn("rounded-lg bg-muted p-[3px]", className)}
    >
      {options.map(({ value: option, label: text, icon: Icon }) => (
        <ToggleGroupItem key={option} value={option} className="max-md:flex-1 max-md:px-2">
          {text}
          <Icon aria-hidden />
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

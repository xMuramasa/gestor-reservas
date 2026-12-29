import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  children?: ReactNode;
}

export function EmptyState({ icon: Icon, title, description, children }: EmptyStateProps) {
  return (
    <div className="grid justify-items-center gap-2 rounded-lg border border-dashed border-input px-6 py-14 text-center">
      <Icon aria-hidden className="size-6 text-muted-foreground" />
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      <p className="mb-2 max-w-[46ch] text-pretty text-muted-foreground">{description}</p>
      {children}
    </div>
  );
}

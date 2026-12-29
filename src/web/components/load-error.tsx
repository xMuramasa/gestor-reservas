import { RotateCwIcon, TriangleAlertIcon } from "lucide-react";
import { EmptyState } from "@/components/empty-state.tsx";
import { Button } from "@/components/ui/button.tsx";
import type { ApiError } from "@/lib/api.ts";
import { errorMessage } from "@/lib/errors.ts";

interface LoadErrorProps {
  title: string;
  error: ApiError;
  onRetry: () => void;
}

export function LoadError({ title, error, onRetry }: LoadErrorProps) {
  return (
    <div role="alert">
      <EmptyState icon={TriangleAlertIcon} title={title} description={errorMessage(error)}>
        <Button variant="outline" onClick={onRetry}>
          Reintentar
          <RotateCwIcon aria-hidden />
        </Button>
      </EmptyState>
    </div>
  );
}

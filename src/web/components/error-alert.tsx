import { BanIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert.tsx";

interface ErrorAlertProps {
  title: string;
  children?: ReactNode;
}

/** Takes the focus when it appears: in a long form on a phone it could be out of sight. */
export function ErrorAlert({ title, children }: ErrorAlertProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <Alert
      ref={ref}
      tabIndex={-1}
      variant="destructive"
      className="border-destructive bg-red-50 outline-none"
    >
      <BanIcon aria-hidden />
      <AlertTitle>{title}</AlertTitle>
      {children && (
        <AlertDescription className="grid justify-items-start gap-2 text-foreground!">
          {children}
        </AlertDescription>
      )}
    </Alert>
  );
}

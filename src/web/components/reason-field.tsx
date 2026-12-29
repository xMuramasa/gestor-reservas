import { MAX_LENGTH } from "@shared/schemas.ts";
import { useId } from "react";
import { FieldError } from "@/components/field-error.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";

interface ReasonFieldProps {
  required: boolean;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  /** For when this field replaces the step the person was on. */
  autoFocus?: boolean;
}

export function ReasonField({ required, value, onChange, error, hint, autoFocus }: ReasonFieldProps) {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{required ? "Motivo (obligatorio)" : "Motivo (opcional)"}</Label>
      <Textarea
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        maxLength={MAX_LENGTH.reason}
        autoFocus={autoFocus}
        aria-invalid={Boolean(error)}
        aria-describedby={`${id}-hint ${id}-error`}
      />
      {hint && (
        <p id={`${id}-hint`} className="text-muted-foreground">
          {hint}
        </p>
      )}
      <FieldError id={`${id}-error`}>{error}</FieldError>
    </div>
  );
}

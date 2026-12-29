import { ClockIcon } from "lucide-react";
import type { FormEvent } from "react";
import { DateTimeField } from "@/components/date-time-field.tsx";
import { Button } from "@/components/ui/button.tsx";
import { useFormAttempt } from "@/hooks/use-form-attempt.ts";
import type { Booking } from "@/lib/api.ts";
import { formatRelative } from "@/lib/format.ts";
import { addTime, HOUR, latest, snap } from "@/lib/time.ts";

/** Two hours more, to the next whole hour. */
export const defaultExtension = (booking: Booking, now: Date) =>
  snap(addTime(latest(booking.endsAt, now), 2 * HOUR), 60);

interface ExtendFormProps {
  booking: Booking;
  value: Date;
  now: Date;
  isSending: boolean;
  onChange: (value: Date) => void;
  onSubmit: () => void;
}

export function ExtendForm({ booking, value, now, isSending, onChange, onSubmit }: ExtendFormProps) {
  const { formRef, showErrors, rejectSubmit } = useFormAttempt();
  const minimum = latest(booking.endsAt, now);
  const isTooEarly = value <= minimum;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (isTooEarly) rejectSubmit();
    else onSubmit();
  }

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="grid gap-3">
      <DateTimeField
        legend="Nuevo término"
        value={value}
        now={now}
        onChange={onChange}
        error={
          showErrors && isTooEarly
            ? `El nuevo término debe ser posterior a ${formatRelative(minimum, now)}.`
            : undefined
        }
      />
      <Button type="submit" variant="outline" disabled={isSending} className="md:justify-self-end">
        Extender
        <ClockIcon aria-hidden />
      </Button>
    </form>
  );
}

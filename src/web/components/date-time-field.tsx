import { type ReactNode, useId } from "react";
import { FieldError } from "@/components/field-error.tsx";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select.tsx";
import { dayOptions, timeOptions } from "@/lib/booking-draft.ts";
import { formatDay, formatTime } from "@/lib/format.ts";
import { dayKey, fromDayAndTime } from "@/lib/time.ts";

interface DateTimeFieldProps {
  legend: string;
  value: Date;
  now: Date;
  onChange: (value: Date) => void;
  disabled?: boolean;
  error?: string;
  /** Marks it without a message of its own, for a conflict explained elsewhere. */
  invalid?: boolean;
  children?: ReactNode;
}

/** Two selects instead of datetime-local, which looks and behaves differently in every browser. */
export function DateTimeField(props: DateTimeFieldProps) {
  const { legend, value, now, onChange, disabled, error, invalid = false, children } = props;
  const errorId = `${useId()}-error`;
  const day = dayKey(value);
  const time = formatTime(value);
  const shared = {
    disabled,
    "aria-invalid": invalid || Boolean(error),
    "aria-describedby": errorId,
    className: "w-full",
  };
  return (
    <fieldset className="grid min-w-0 gap-1.5">
      <legend className="mb-1.5 font-medium">{legend}</legend>
      <div className="grid grid-cols-[1.4fr_1fr] gap-2">
        <NativeSelect
          {...shared}
          aria-label={`Día de ${legend.toLowerCase()}`}
          value={day}
          onChange={(event) => onChange(fromDayAndTime(event.target.value, time))}
        >
          {dayOptions(value, now).map((option) => (
            <NativeSelectOption key={dayKey(option)} value={dayKey(option)}>
              {formatDay(option)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <NativeSelect
          {...shared}
          aria-label={`Hora de ${legend.toLowerCase()}`}
          value={time}
          onChange={(event) => onChange(fromDayAndTime(day, event.target.value))}
        >
          {timeOptions(value, now).map((option) => (
            <NativeSelectOption key={option}>{option}</NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      {children}
      <FieldError id={errorId}>{error}</FieldError>
    </fieldset>
  );
}

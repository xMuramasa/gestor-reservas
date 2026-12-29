import { type Kind, needsReason, RESERVATION_KINDS } from "@shared/rules.ts";
import { CheckIcon, XIcon } from "lucide-react";
import type { FormEvent, ReactNode } from "react";
import { DateTimeField } from "@/components/date-time-field.tsx";
import { DescriptionList } from "@/components/description-list.tsx";
import { FieldError } from "@/components/field-error.tsx";
import { ReasonField } from "@/components/reason-field.tsx";
import { Segmented } from "@/components/segmented.tsx";
import { KIND_ICON } from "@/components/status.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import {
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { Label } from "@/components/ui/label.tsx";
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from "@/components/ui/native-select.tsx";
import { useFormAttempt } from "@/hooks/use-form-attempt.ts";
import { groupByCategory, type Item } from "@/lib/board.ts";
import { type BookingDraft, draftRange, moveStart, validateDraft } from "@/lib/booking-draft.ts";
import { formatTime, itemOption } from "@/lib/format.ts";
import { KIND_TEXT } from "@/lib/labels.ts";

const KIND_OPTIONS = RESERVATION_KINDS.map((kind) => ({
  value: kind,
  label: KIND_TEXT[kind].name,
  icon: KIND_ICON[kind],
}));

interface BookingFormProps {
  items: Item[];
  draft: BookingDraft;
  now: Date;
  isSending: boolean;
  hasConflict: boolean;
  error: ReactNode;
  onChange: (draft: BookingDraft) => void;
  onSubmit: () => void;
}

export function BookingForm(props: BookingFormProps) {
  const { items, draft, now, isSending, hasConflict, error, onChange, onSubmit } = props;
  const { formRef, showErrors, rejectSubmit } = useFormAttempt();
  const problems = validateDraft(draft, now);
  const errors = showErrors ? problems : {};
  const { startsAt, endsAt } = draftRange(draft, now);
  const item = items.find(({ id }) => id === draft.itemId);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (Object.keys(problems).length > 0) rejectSubmit();
    else onSubmit();
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Nueva reserva</DialogTitle>
        <DialogDescription>El ítem queda bloqueado para el resto durante ese horario.</DialogDescription>
      </DialogHeader>
      <form ref={formRef} onSubmit={submit} noValidate className="grid gap-4">
        <div className="grid gap-1.5">
          <Label htmlFor="booking-item">Ítem</Label>
          <NativeSelect
            id="booking-item"
            className="w-full"
            value={draft.itemId}
            onChange={(event) => onChange({ ...draft, itemId: event.target.value })}
            aria-invalid={Boolean(errors.itemId)}
            aria-describedby="booking-item-error"
          >
            <NativeSelectOption value="">Elige un ítem</NativeSelectOption>
            {groupByCategory(items).map((group) => (
              <NativeSelectOptGroup key={group.category} label={group.category}>
                {group.items.map((option) => (
                  <NativeSelectOption key={option.id} value={option.id}>
                    {itemOption(option)}
                  </NativeSelectOption>
                ))}
              </NativeSelectOptGroup>
            ))}
          </NativeSelect>
          <FieldError id="booking-item-error">{errors.itemId}</FieldError>
          {item && item.metadata.length > 0 && <DescriptionList entries={item.metadata} />}
        </div>

        <fieldset className="min-w-0">
          <legend className="mb-1.5 font-medium">Tipo</legend>
          <Segmented<Kind>
            label="Tipo"
            value={draft.kind}
            options={KIND_OPTIONS}
            onChange={(kind) => onChange({ ...draft, kind })}
            className="w-full *:flex-1"
          />
        </fieldset>

        <DateTimeField
          legend="Inicio"
          value={startsAt}
          now={now}
          onChange={(value) => onChange(moveStart(draft, { fromNow: false, startsAt: value }, now))}
          disabled={draft.fromNow}
          error={errors.startsAt}
          invalid={hasConflict}
        >
          <Label className="min-h-7 w-fit font-normal max-md:min-h-11 pointer-coarse:min-h-11">
            <Checkbox
              checked={draft.fromNow}
              onCheckedChange={(checked) =>
                onChange(moveStart(draft, { fromNow: checked === true, startsAt }, now))
              }
            />
            Desde ahora ({formatTime(now)})
          </Label>
        </DateTimeField>

        <DateTimeField
          legend="Término"
          value={endsAt}
          now={now}
          onChange={(value) => onChange({ ...draft, endsAt: value })}
          error={errors.endsAt}
          invalid={hasConflict}
        />

        {error}

        <ReasonField
          required={needsReason(draft.kind)}
          value={draft.reason}
          onChange={(reason) => onChange({ ...draft, reason })}
          error={errors.reason}
        />

        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Cerrar
              <XIcon aria-hidden />
            </Button>
          </DialogClose>
          <Button type="submit" disabled={isSending}>
            {KIND_TEXT[draft.kind].create}
            <CheckIcon aria-hidden />
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}

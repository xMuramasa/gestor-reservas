import { Undo2Icon, XIcon } from "lucide-react";
import { type FormEvent, useState } from "react";
import { ReasonField } from "@/components/reason-field.tsx";
import { Button } from "@/components/ui/button.tsx";
import { DialogFooter } from "@/components/ui/dialog.tsx";
import { useFormAttempt } from "@/hooks/use-form-attempt.ts";

interface CancelReasonFormProps {
  /** "reserva" or "mantención" */
  noun: string;
  isSending: boolean;
  onBack: () => void;
  onConfirm: (reason: string) => void;
}

/** Cancelling what somebody else booked needs an explanation. */
export function CancelReasonForm({ noun, isSending, onBack, onConfirm }: CancelReasonFormProps) {
  const [reason, setReason] = useState("");
  const { formRef, showErrors, rejectSubmit } = useFormAttempt();

  function submit(event: FormEvent) {
    event.preventDefault();
    if (reason.trim()) onConfirm(reason.trim());
    else rejectSubmit();
  }

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="grid gap-3">
      <ReasonField
        required
        autoFocus
        value={reason}
        onChange={setReason}
        hint="Queda en el registro."
        error={showErrors && !reason.trim() ? "Escribe el motivo de la cancelación." : undefined}
      />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onBack}>
          Volver
          <Undo2Icon aria-hidden />
        </Button>
        <Button type="submit" variant="destructive" disabled={isSending}>
          Cancelar {noun}
          <XIcon aria-hidden />
        </Button>
      </DialogFooter>
    </form>
  );
}

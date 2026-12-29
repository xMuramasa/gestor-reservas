import { useEffect, useRef, useState } from "react";

/**
 * Errors stay hidden until the first failed submit, and from then on they follow what is typed.
 * Each failed submit moves the focus to the first invalid field.
 */
export function useFormAttempt() {
  const formRef = useRef<HTMLFormElement>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);

  useEffect(() => {
    if (failedAttempts === 0) return;
    formRef.current?.querySelector<HTMLElement>("[aria-invalid=true]:not(:disabled)")?.focus();
  }, [failedAttempts]);

  return {
    formRef,
    showErrors: failedAttempts > 0,
    rejectSubmit: () => setFailedAttempts((count) => count + 1),
  };
}

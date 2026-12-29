interface FieldErrorProps {
  id: string;
  children: string | undefined;
}

/** The field points here with aria-describedby, so the element only exists while there is an error. */
export function FieldError({ id, children }: FieldErrorProps) {
  if (!children) return null;
  return (
    <p id={id} className="text-[13px] text-destructive">
      {children}
    </p>
  );
}

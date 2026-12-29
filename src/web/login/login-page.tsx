import { usernameSchema } from "@shared/schemas.ts";
import { ArrowRightIcon, UserPlusIcon } from "lucide-react";
import { type FormEvent, useState } from "react";
import { FieldError } from "@/components/field-error.tsx";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { useFormAttempt } from "@/hooks/use-form-attempt.ts";
import { useSignIn } from "@/hooks/use-session.ts";
import { errorMessage } from "@/lib/errors.ts";

export function LoginPage() {
  const [text, setText] = useState("");
  const signIn = useSignIn("session");
  const createUser = useSignIn("users");
  const { formRef, showErrors, rejectSubmit } = useFormAttempt();

  const parsed = usernameSchema.safeParse({ username: text });
  const username = parsed.data?.username;
  const isUnknown = signIn.error?.code === "USER_NOT_FOUND";
  const failure = createUser.error ?? (isUnknown ? null : signIn.error);
  const error =
    showErrors && !parsed.success
      ? "Escribe un usuario de 2 a 30 letras o números, sin espacios."
      : failure
        ? errorMessage(failure)
        : undefined;

  function submit(event: FormEvent) {
    event.preventDefault();
    createUser.reset();
    if (username) signIn.mutate(username);
    else rejectSubmit();
  }

  function edit(next: string) {
    setText(next);
    signIn.reset();
    createUser.reset();
  }

  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="grid w-full max-w-sm gap-5 rounded-lg border p-6 shadow-sm">
        <header className="grid gap-1.5">
          <h1 className="text-xl font-semibold tracking-tight">Gestor de reservas</h1>
          <p className="text-muted-foreground">Ingresa para ver y reservar los ítems del equipo.</p>
        </header>
        <form ref={formRef} onSubmit={submit} noValidate className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="username">Usuario</Label>
            <Input
              id="username"
              value={text}
              onChange={(event) => edit(event.target.value)}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="Por ejemplo, javiera"
              aria-invalid={Boolean(error)}
              aria-describedby="username-error"
            />
            <FieldError id="username-error">{error}</FieldError>
          </div>
          <Button type="submit" variant={isUnknown ? "outline" : "default"} disabled={signIn.isPending}>
            Ingresar
            <ArrowRightIcon aria-hidden />
          </Button>
          {isUnknown && username && (
            <Alert role="status" className="px-3 py-2.5">
              <UserPlusIcon aria-hidden />
              <AlertTitle className="wrap-anywhere">El usuario “{username}” no existe</AlertTitle>
              <AlertDescription className="grid justify-items-start gap-2.5">
                Revisa cómo lo escribiste o créalo ahora.
                <Button
                  type="button"
                  className="h-auto min-h-9 py-1.5 wrap-anywhere whitespace-normal max-md:min-h-11"
                  disabled={createUser.isPending}
                  onClick={() => createUser.mutate(username)}
                >
                  Crear “{username}” e ingresar
                  <UserPlusIcon aria-hidden />
                </Button>
              </AlertDescription>
            </Alert>
          )}
        </form>
        <p className="text-muted-foreground">Solo para pruebas: ingresas con tu usuario, sin contraseña.</p>
      </div>
    </main>
  );
}

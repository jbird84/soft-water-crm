"use client";

import { useActionState } from "react";
import { signIn } from "@/modules/auth/actions";
import { Button } from "@/ui/Button";
import { Field, FormError, Input } from "@/ui/Field";
import { PasswordInput } from "@/ui/PasswordInput";

export function LoginForm() {
  const [state, action, pending] = useActionState(signIn, null);

  return (
    <form action={action} className="space-y-4">
      <Field label="Email">
        <Input name="email" type="email" autoComplete="email" required autoFocus />
      </Field>
      <Field label="Password">
        <PasswordInput name="password" autoComplete="current-password" required />
      </Field>
      <FormError message={state && !state.ok ? state.error : null} />
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}

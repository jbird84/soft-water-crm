"use client";

import { useActionState } from "react";
import { createFirstAdmin } from "@/modules/auth/actions";
import { Button } from "@/ui/Button";
import { EmailInput } from "@/ui/ContactInputs";
import { Field, FormError, Input } from "@/ui/Field";
import { PasswordInput } from "@/ui/PasswordInput";

export function SetupForm() {
  const [state, action, pending] = useActionState(createFirstAdmin, null);

  return (
    <form action={action} className="space-y-4">
      <Field label="Your name">
        <Input name="name" autoComplete="name" required autoFocus />
      </Field>
      <Field label="Email">
        <EmailInput name="email" required />
      </Field>
      <Field label="Password" hint="At least 10 characters">
        <PasswordInput name="password" autoComplete="new-password" minLength={10} required />
      </Field>
      <FormError message={state && !state.ok ? state.error : null} />
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Creating…" : "Create admin account"}
      </Button>
    </form>
  );
}

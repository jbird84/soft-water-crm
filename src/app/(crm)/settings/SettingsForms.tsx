"use client";

import { useActionState } from "react";
import { saveBusinessSettingsAction } from "@/modules/settings/actions";
import type { Settings } from "@/modules/settings/service";
import { changeMyPasswordAction } from "@/modules/users/actions";
import { Button } from "@/ui/Button";
import { Field, FormError, Input } from "@/ui/Field";
import { PasswordInput } from "@/ui/PasswordInput";

function Saved({ message }: { message?: string }) {
  return message ? <p className="text-sm text-brand-strong">{message}</p> : null;
}

export function MyPasswordForm() {
  const [state, action, pending] = useActionState(changeMyPasswordAction, null);
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <div className="min-w-60 flex-1">
        <Field label="New password" hint="At least 10 characters">
          <PasswordInput name="password" autoComplete="new-password" minLength={10} required />
        </Field>
      </div>
      <Button type="submit" disabled={pending} className="mb-5">
        Change password
      </Button>
      <div className="w-full">
        <FormError message={state && !state.ok ? state.error : null} />
        <Saved message={state?.ok ? state.data : undefined} />
      </div>
    </form>
  );
}

export function BusinessForm({ settings }: { settings: Settings }) {
  const [state, action, pending] = useActionState(saveBusinessSettingsAction, null);
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <Field label="Business name">
        <Input name="business_name" defaultValue={settings.business_name} required />
      </Field>
      <Field label="Time zone" hint="Used for dates and the Day/Month/Year stats">
        <Input name="time_zone" defaultValue={settings.time_zone} required />
      </Field>
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button type="submit" disabled={pending}>
          Save
        </Button>
        <FormError message={state && !state.ok ? state.error : null} />
        <Saved message={state?.ok ? state.data : undefined} />
      </div>
    </form>
  );
}

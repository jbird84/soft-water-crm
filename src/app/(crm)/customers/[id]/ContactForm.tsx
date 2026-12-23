"use client";

import { useActionState } from "react";
import { formatPhone } from "@/lib/phone";
import { updateContactAction } from "@/modules/contacts/actions";
import type { Contact } from "@/modules/contacts/service";
import { Button } from "@/ui/Button";
import { EmailInput, PhoneInput, ZipInput } from "@/ui/ContactInputs";
import { Field, FormError, Input } from "@/ui/Field";

export function ContactForm({ contact }: { contact: Contact }) {
  const [state, action, pending] = useActionState(updateContactAction, null);

  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="id" value={contact.id} />
      <Field label="Name">
        <Input name="name" defaultValue={contact.name === "No name" ? "" : contact.name} />
      </Field>
      <Field label="Phone" hint="Their phone is what ties every job to this profile">
        <PhoneInput name="phone" defaultValue={formatPhone(contact.phone)} required />
      </Field>
      <Field label="Email">
        <EmailInput name="email" defaultValue={contact.email ?? ""} />
      </Field>
      <Field label="Birthday" hint="Shows on the calendar once they're a customer">
        <Input name="birthDate" type="date" defaultValue={contact.birthDate ?? ""} />
      </Field>
      <Field label="Street address">
        <Input name="address" defaultValue={contact.address ?? ""} />
      </Field>
      <Field label="City">
        <Input name="city" defaultValue={contact.city ?? ""} />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="State">
          <Input name="state" maxLength={2} defaultValue={contact.state ?? ""} />
        </Field>
        <Field label="ZIP">
          <ZipInput name="zip" defaultValue={contact.zip ?? ""} />
        </Field>
      </div>
      <FormError message={state && !state.ok ? state.error : null} />
      {state?.ok && <p className="text-sm text-brand-strong">{state.data}</p>}
      <Button type="submit" disabled={pending}>
        Save
      </Button>
    </form>
  );
}

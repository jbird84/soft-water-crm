"use client";

import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import { JOB_TYPES, type JobType } from "@/lib/jobs";
import { createLeadAction } from "@/modules/leads/actions";
import { Button } from "@/ui/Button";
import { EmailInput, PhoneInput, ZipInput } from "@/ui/ContactInputs";
import { Field, FormError, Input, Select } from "@/ui/Field";
import { Modal, type Resettable, withReset } from "@/ui/Modal";

/** For phone-in or walk-in jobs. Website orders come in on their own. */
export const AddLeadButton = withReset(function AddLeadButton({ canSetPrice, reset }: { canSetPrice: boolean } & Resettable) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(async (prev: unknown, form: FormData) => {
    const result = await createLeadAction(prev, form);
    if (result.ok) {
      reset();
      router.push(`/leads/${result.data}`);
    }
    return result;
  }, null);

  return (
    <>
      <Button onClick={() => setOpen(true)}>Add lead</Button>
      <Modal open={open} onClose={() => reset()} title="Add a lead">
        <form action={action} className="grid gap-4 sm:grid-cols-2">
          <Field label="Name">
            <Input name="name" required />
          </Field>
          <Field label="Phone" hint="If they're already in the CRM, the lead joins their profile">
            <PhoneInput name="phone" required />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Job">
              <Input name="title" placeholder="Water Softener" required />
            </Field>
          </div>
          {canSetPrice && (
            <Field label="Price">
              <Input name="price" inputMode="decimal" placeholder="2,888" />
            </Field>
          )}
          <Field label="Job type" hint="Set the install date and time on the lead">
            <Select name="jobType" defaultValue="">
              <option value="">Pick one</option>
              {(Object.keys(JOB_TYPES) as JobType[]).map((t) => (
                <option key={t} value={t}>
                  {JOB_TYPES[t].label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Email">
            <EmailInput name="email" />
          </Field>
          <Field label="Birthday" hint="Optional. Shows on the calendar once they're a customer">
            <Input name="birthDate" type="date" />
          </Field>
          <Field label="Street address">
            <Input name="address" />
          </Field>
          <Field label="City">
            <Input name="city" />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="State">
              <Input name="state" maxLength={2} />
            </Field>
            <Field label="ZIP">
              <ZipInput name="zip" />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <FormError message={state && !state.ok ? state.error : null} />
          </div>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button variant="secondary" onClick={() => reset()}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Adding…" : "Add lead"}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
});

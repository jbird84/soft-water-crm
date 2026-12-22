"use client";

import { useActionState, useState, useTransition } from "react";
import { formatPhone } from "@/lib/phone";
import { addContractorAction, deleteContractorAction, updateContractorAction } from "@/modules/contractors/actions";
import type { Contractor } from "@/modules/contractors/service";
import { Button } from "@/ui/Button";
import { Field, FormError, Input } from "@/ui/Field";
import { Modal } from "@/ui/Modal";

/** "Add contractor" when no contractor is given, otherwise "Edit". */
export function ContractorButton({ contractor }: { contractor?: Contractor }) {
  const [open, setOpen] = useState(false);
  const [deleting, startDelete] = useTransition();
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [state, action, pending] = useActionState(async (prev: unknown, form: FormData) => {
    const result = await (contractor ? updateContractorAction : addContractorAction)(prev, form);
    if (result.ok) setOpen(false);
    return result;
  }, null);

  return (
    <>
      <Button size={contractor ? "sm" : "md"} variant={contractor ? "secondary" : "primary"} onClick={() => setOpen(true)}>
        {contractor ? "Edit" : "Add contractor"}
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title={contractor ? `Edit ${contractor.name}` : "Add a contractor"}>
        <form action={action} className="space-y-4">
          {contractor && <input type="hidden" name="id" value={contractor.id} />}
          <Field label="Name">
            <Input name="name" defaultValue={contractor?.name} required />
          </Field>
          <Field label="Phone">
            <Input name="phone" type="tel" defaultValue={contractor?.phone ? formatPhone(contractor.phone) : ""} />
          </Field>
          <Field label="Email">
            <Input name="email" type="email" defaultValue={contractor?.email ?? ""} />
          </Field>
          {contractor && (
            <label className="flex items-center gap-2 text-sm text-ink">
              <input type="checkbox" name="active" defaultChecked={contractor.active} className="size-4 accent-brand-strong" />
              Active (shows up when assigning jobs)
            </label>
          )}
          <FormError message={(state && !state.ok ? state.error : null) ?? deleteError} />
          <div className="flex items-center justify-between gap-2">
            {contractor ? (
              <Button
                variant="ghost"
                className="text-danger"
                disabled={deleting}
                onClick={() => {
                  if (!confirm(`Delete ${contractor.name}? Their jobs stay, just unassigned.`)) return;
                  startDelete(async () => {
                    const result = await deleteContractorAction(contractor.id);
                    if (result.ok) setOpen(false);
                    else setDeleteError(result.error);
                  });
                }}
              >
                Delete
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending}>
                Save
              </Button>
            </div>
          </div>
        </form>
      </Modal>
    </>
  );
}

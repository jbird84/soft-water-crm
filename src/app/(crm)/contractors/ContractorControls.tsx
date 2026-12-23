"use client";

import { useActionState, useState, useTransition } from "react";
import { formatPhone } from "@/lib/phone";
import {
  addContractorAction,
  deleteContractorAction,
  removeAppAccessAction,
  sendAppInviteAction,
  setAppPasswordAction,
  updateContractorAction,
} from "@/modules/contractors/actions";
import type { Contractor } from "@/modules/contractors/service";
import { Button } from "@/ui/Button";
import { EmailInput, PhoneInput, ZipInput } from "@/ui/ContactInputs";
import { Field, FormError, Input } from "@/ui/Field";
import { ImageInput } from "@/ui/ImageInput";
import { Modal, type Resettable, withReset } from "@/ui/Modal";

/** "Add contractor" when no contractor is given, otherwise "Edit". */
export const ContractorButton = withReset(function ContractorButton({ contractor, reset }: { contractor?: Contractor } & Resettable) {
  const [open, setOpen] = useState(false);
  const [deleting, startDelete] = useTransition();
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [appPassword, setAppPassword] = useState("");
  const [state, action, pending] = useActionState(async (prev: unknown, form: FormData) => {
    const result = await (contractor ? updateContractorAction : addContractorAction)(prev, form);
    if (result.ok) {
      if (typeof result.data === "string") alert(result.data);
      reset();
    }
    return result;
  }, null);

  return (
    <>
      <Button size={contractor ? "sm" : "md"} variant={contractor ? "secondary" : "primary"} onClick={() => setOpen(true)}>
        {contractor ? "Edit" : "Add contractor"}
      </Button>
      <Modal open={open} onClose={() => reset()} title={contractor ? `Edit ${contractor.name}` : "Add a contractor"}>
        <form action={action} className="space-y-4">
          {contractor && <input type="hidden" name="id" value={contractor.id} />}
          <ImageInput path={contractor?.imagePath} name={contractor?.name ?? "Contractor"} kind="person" />
          <Field label="Name">
            <Input name="name" defaultValue={contractor?.name} required />
          </Field>
          <Field label="Phone">
            <PhoneInput name="phone" defaultValue={contractor?.phone ? formatPhone(contractor.phone) : ""} />
          </Field>
          <Field label="Email">
            <EmailInput name="email" defaultValue={contractor?.email ?? ""} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Home ZIP" hint={contractor?.city ? `${contractor.city}, ${contractor.state}` : "Sets their city"}>
              <ZipInput name="zip" defaultValue={contractor?.zip ?? ""} required />
            </Field>
            <Field label="Travels up to" hint="Miles from their ZIP">
              <Input name="radiusMiles" type="number" min={1} max={500} defaultValue={contractor?.radiusMiles ?? 50} required />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" name="wellInstalls" defaultChecked={contractor?.wellInstalls} className="size-4 accent-brand-strong" />
            Does well water softener installs
          </label>
          {!contractor && (
            <div className="space-y-3 rounded-xl border border-border p-4">
              <Field label="Job app password" hint="Optional. Lets them sign in to the job app with their email. It's not put in the email, so tell them yourself.">
                <div className="flex gap-2">
                  <Input name="appPassword" value={appPassword} onChange={(e) => setAppPassword(e.target.value)} minLength={8} autoComplete="off" />
                  <Button variant="secondary" onClick={() => setAppPassword(readablePassword())}>
                    Make one
                  </Button>
                </div>
              </Field>
              {appPassword && (
                <label className="flex items-center gap-2 text-sm text-ink">
                  <input type="checkbox" name="sendInvite" defaultChecked className="size-4 accent-brand-strong" />
                  Email them the app link and home-screen setup steps
                </label>
              )}
            </div>
          )}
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
                    if (result.ok) reset();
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
              <Button variant="secondary" onClick={() => reset()}>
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
});


const WORDS = ["Blue", "River", "Salt", "Stone", "Maple", "Cedar", "Rain", "Pine", "Lake", "Clear", "Spring", "Valley", "Brook", "Ridge"];

/** An easy-to-say password, like "River-Maple-482". */
function readablePassword() {
  const pick = () => WORDS[crypto.getRandomValues(new Uint32Array(1))[0] % WORDS.length];
  const digits = String(100 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900));
  return `${pick()}-${pick()}-${digits}`;
}

/** Contractor app sign-in: set or reset the password, send the setup email, or turn it off. */
export const AppAccessButton = withReset(function AppAccessButton({ contractor, reset }: { contractor: Contractor } & Resettable) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [sendInvite, setSendInvite] = useState(!contractor.appAccess);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const run = (action: () => Promise<{ ok: boolean; error?: string }>, success: string) =>
    startTransition(async () => {
      const result = await action();
      setMessage(result.ok ? { ok: true, text: success } : { ok: false, text: result.error ?? "Something went wrong." });
      if (result.ok) setPassword("");
    });

  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => (setMessage(null), setOpen(true))}>
        App access
      </Button>
      <Modal open={open} onClose={() => reset()} title={`${contractor.name}: job app`}>
        {!contractor.email ? (
          <p className="text-sm text-body">Add their email first (Edit). It&apos;s what they sign in with.</p>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-body">
              {contractor.appAccess ? (
                <>
                  They can sign in at the job app as <strong>{contractor.email}</strong>.
                </>
              ) : (
                <>
                  Set a password to let them sign in as <strong>{contractor.email}</strong>.
                </>
              )}
            </p>
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                run(
                  () => setAppPasswordAction(contractor.id, password, sendInvite),
                  sendInvite ? "Password saved and setup email sent. Tell them the password by phone." : "Password saved. Tell them the new password.",
                );
              }}
            >
              <Field label={contractor.appAccess ? "New password" : "Password"} hint="At least 8 characters. It's not put in the email.">
                <div className="flex gap-2">
                  <Input value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required autoComplete="off" />
                  <Button variant="secondary" onClick={() => setPassword(readablePassword())}>
                    Make one
                  </Button>
                </div>
              </Field>
              <label className="flex items-center gap-2 text-sm text-ink">
                <input type="checkbox" checked={sendInvite} onChange={(e) => setSendInvite(e.target.checked)} className="size-4 accent-brand-strong" />
                Email them the app link and home-screen setup steps
              </label>
              <Button type="submit" disabled={pending || password.length < 8}>
                {contractor.appAccess ? "Reset password" : "Turn on app access"}
              </Button>
            </form>

            {contractor.appAccess && (
              <div className="flex flex-wrap gap-2 border-t border-border pt-4">
                <Button variant="secondary" size="sm" disabled={pending} onClick={() => run(() => sendAppInviteAction(contractor.id), "Setup email sent.")}>
                  Send setup email again
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-danger"
                  disabled={pending}
                  onClick={() => {
                    if (!confirm(`Turn off ${contractor.name}'s app access? They're signed out and stop getting notifications.`)) return;
                    run(() => removeAppAccessAction(contractor.id), "App access turned off.");
                  }}
                >
                  Turn off app access
                </Button>
              </div>
            )}

            {message && (
              <p role="status" className={`rounded-lg px-3 py-2 text-sm ${message.ok ? "bg-brand-soft text-brand-strong" : "bg-danger-soft text-danger"}`}>
                {message.text}
              </p>
            )}
          </div>
        )}
      </Modal>
    </>
  );
});


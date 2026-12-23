"use client";

import { useActionState, useState, useTransition } from "react";
import type { Role } from "@/modules/auth/permissions";
import {
  createUserAction,
  deleteUserAction,
  resetPasswordAction,
  setUserPhotoAction,
  updateUserAction,
} from "@/modules/users/actions";
import type { CrmUser } from "@/modules/users/service";
import { Button } from "@/ui/Button";
import { EmailInput } from "@/ui/ContactInputs";
import { Field, FormError, Input, Select } from "@/ui/Field";
import { ImageInput } from "@/ui/ImageInput";
import { Modal, type Resettable, withReset } from "@/ui/Modal";

export const AddUserButton = withReset(function AddUserButton({ reset }: Resettable) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(async (prev: unknown, form: FormData) => {
    const result = await createUserAction(prev, form);
    if (result.ok) reset();
    return result;
  }, null);

  return (
    <>
      <Button onClick={() => setOpen(true)}>Add user</Button>
      <Modal open={open} onClose={() => reset()} title="Add a user">
        <form action={action} className="space-y-4">
          <ImageInput name="New user" kind="person" />
          <Field label="Name">
            <Input name="name" required />
          </Field>
          <Field label="Email">
            <EmailInput name="email" required />
          </Field>
          <Field label="Role">
            <Select name="role" defaultValue="limited">
              <option value="limited">Limited</option>
              <option value="admin">Admin</option>
            </Select>
          </Field>
          <Field label="Temporary password" hint="Give this to them; they can change it in Settings after signing in.">
            <Input name="password" minLength={10} required />
          </Field>
          <FormError message={state && !state.ok ? state.error : null} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => reset()}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Adding…" : "Add user"}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
});


export function UserRowActions({ user }: { user: CrmUser }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [resetOpen, setResetOpen] = useState(false);

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    startTransition(async () => {
      const result = await fn();
      setError(result.ok ? null : (result.error ?? null));
    });

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        aria-label={`Role for ${user.name}`}
        className="h-8 w-28"
        value={user.role}
        disabled={pending}
        onChange={(e) => run(() => updateUserAction(user.id, { role: e.target.value as Role }))}
      >
        <option value="admin">Admin</option>
        <option value="limited">Limited</option>
      </Select>
      <Button
        size="sm"
        variant="secondary"
        disabled={pending}
        onClick={() => run(() => updateUserAction(user.id, { active: !user.active }))}
      >
        {user.active ? "Turn off" : "Turn on"}
      </Button>
      <Button size="sm" variant="secondary" onClick={() => setResetOpen(true)}>
        Reset password
      </Button>
      <Button
        size="sm"
        variant="ghost"
        className="text-danger"
        disabled={pending}
        onClick={() => {
          if (confirm(`Delete ${user.name}? They won't be able to sign in again.`)) run(() => deleteUserAction(user.id));
        }}
      >
        Delete
      </Button>
      {error && <p className="w-full text-sm text-danger">{error}</p>}

      {resetOpen && <ResetPasswordModal user={user} open onClose={() => setResetOpen(false)} />}
    </div>
  );
}

function ResetPasswordModal({ user, open, onClose }: { user: CrmUser; open: boolean; onClose: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <Modal open={open} onClose={onClose} title={`New password for ${user.name}`}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          startTransition(async () => {
            const result = await resetPasswordAction(user.id, password);
            if (result.ok) {
              setPassword("");
              onClose();
            } else setError(result.error);
          });
        }}
      >
        <Field label="Temporary password" hint="At least 10 characters">
          <Input value={password} onChange={(e) => setPassword(e.target.value)} minLength={10} required />
        </Field>
        <FormError message={error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            Set password
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/** Change a user's photo: anyone their own, admins anyone's. */
export const UserPhotoButton = withReset(function UserPhotoButton({ user, reset }: { user: Pick<CrmUser, "id" | "name" | "imagePath"> } & Resettable) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(async (prev: unknown, form: FormData) => {
    const result = await setUserPhotoAction(prev, form);
    if (result.ok) reset();
    return result;
  }, null);

  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
        Photo
      </Button>
      <Modal open={open} onClose={() => reset()} title={`Photo for ${user.name}`}>
        <form action={action} className="space-y-4">
          <input type="hidden" name="id" value={user.id} />
          <ImageInput path={user.imagePath} name={user.name} kind="person" />
          <FormError message={state && !state.ok ? state.error : null} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => reset()}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              Save
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
});


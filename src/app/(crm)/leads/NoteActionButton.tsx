"use client";

import { useState, useTransition } from "react";
import type { ActionResult } from "@/lib/result";
import { Button } from "@/ui/Button";
import { Field, FormError, Textarea } from "@/ui/Field";
import { Modal, type Resettable, withReset } from "@/ui/Modal";

/** A button that won't act until a note is written (Follow-ups, Complete Job). */
export const NoteActionButton = withReset(function NoteActionButton({
  label,
  title,
  prompt,
  confirmLabel,
  variant,
  onConfirm, reset }: {
  label: string;
  title: string;
  prompt: string;
  confirmLabel: string;
  variant: "primary" | "secondary";
  onConfirm: (note: string) => Promise<ActionResult>;
} & Resettable) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const close = reset;

  return (
    <>
      <Button size="sm" variant={variant} className="w-full" onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Modal open={open} onClose={close} title={title}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!note.trim()) return setError("A note is required.");
            startTransition(async () => {
              const result = await onConfirm(note);
              if (result.ok) {
                setNote("");
                close();
              } else setError(result.error);
            });
          }}
        >
          <Field label={prompt}>
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} required autoFocus />
          </Field>
          <FormError message={error} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={close}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending || !note.trim()}>
              {pending ? "Saving…" : confirmLabel}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
});


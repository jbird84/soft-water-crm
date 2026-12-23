"use client";

import { useState, useTransition } from "react";
import { formatDateTime } from "@/lib/dates";
import type { Activity, ActivityKind } from "@/modules/activity/service";
import { addLeadNoteAction } from "@/modules/leads/actions";
import { Button } from "@/ui/Button";
import { FormError, Textarea } from "@/ui/Field";

const KIND_LABELS: Record<ActivityKind, string> = {
  note: "Note",
  created: "New lead",
  stage: "Moved",
  follow_up: "Moved to Follow-ups",
  reopened: "Back to Leads",
  completed: "Job completed",
  payment: "Payment",
  assigned: "Contractor",
  product: "Product",
  job: "Contractor app",
  rescheduled: "Schedule",
};

/** Notes and history, newest first. Pass leadId to allow adding notes. */
export function Timeline({ items, leadId }: { items: Activity[]; leadId?: string }) {
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="space-y-5">
      {leadId && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            startTransition(async () => {
              const result = await addLeadNoteAction(leadId, note);
              if (result.ok) setNote("");
              setError(result.ok ? null : result.error);
            });
          }}
        >
          <Textarea
            aria-label="New note"
            placeholder="Add a note: a call, a text, what they said…"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="min-h-20"
          />
          <FormError message={error} />
          <Button type="submit" size="sm" disabled={pending || !note.trim()}>
            Add note
          </Button>
        </form>
      )}

      {items.length === 0 ? (
        <p className="text-sm text-muted">Nothing yet.</p>
      ) : (
        <ol className="space-y-4">
          {items.map((item) => (
            <li key={item.id} className="border-l-2 border-border pl-4">
              <p className="text-xs text-muted">
                <span className="font-semibold text-body">{KIND_LABELS[item.kind]}</span> · {formatDateTime(item.createdAt)}
                {item.authorName && ` · ${item.authorName}`}
              </p>
              <p className="mt-0.5 whitespace-pre-wrap text-sm text-ink">{item.body}</p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

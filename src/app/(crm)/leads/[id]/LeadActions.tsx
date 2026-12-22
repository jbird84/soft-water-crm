"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { completeLeadAction, deleteLeadAction, moveToFollowUpAction, reopenLeadAction } from "@/modules/leads/actions";
import type { LeadView } from "@/modules/leads/types";
import type { Stage } from "@/modules/pipeline/service";
import { Button } from "@/ui/Button";
import { FormError, Select } from "@/ui/Field";
import { Card, CardHeader } from "@/ui/Page";
import { NoteActionButton } from "../NoteActionButton";

export function LeadActions({
  lead,
  stage,
  stages,
  canDelete,
}: {
  lead: LeadView;
  stage?: Stage;
  stages: Stage[];
  canDelete: boolean;
}) {
  const router = useRouter();
  const [reopenStage, setReopenStage] = useState(stages[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (lead.status === "completed") return null;

  return (
    <Card>
      <CardHeader title="Actions" />
      <div className="space-y-2 p-5">
        {lead.status === "open" && stage?.systemKey === "installed" && (
          <NoteActionButton
            label="Complete Job"
            title="Complete this job"
            prompt="Notes about the job (required). This moves it to their customer profile."
            confirmLabel="Complete job"
            variant="primary"
            onConfirm={(note) => completeLeadAction(lead.id, note)}
          />
        )}
        {lead.status === "open" && (
          <NoteActionButton
            label="Move to Follow-ups"
            title="Move to Follow-ups"
            prompt="Why don't they want service right now? (required)"
            confirmLabel="Move to Follow-ups"
            variant="secondary"
            onConfirm={(note) => moveToFollowUpAction(lead.id, note)}
          />
        )}
        {lead.status === "follow_up" && (
          <div className="space-y-2">
            <p className="text-sm text-muted">Ready to go ahead? Put them back on the board.</p>
            <Select aria-label="Stage" value={reopenStage} onChange={(e) => setReopenStage(e.target.value)}>
              {stages.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
            <Button
              className="w-full"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const result = await reopenLeadAction(lead.id, reopenStage);
                  setError(result.ok ? null : result.error);
                })
              }
            >
              Move back to Leads
            </Button>
          </div>
        )}
        {canDelete && (
          <Button
            variant="ghost"
            className="w-full text-danger"
            disabled={pending}
            onClick={() => {
              if (!confirm("Delete this lead for good? Use Follow-ups instead if they might come back.")) return;
              startTransition(async () => {
                const result = await deleteLeadAction(lead.id);
                if (result.ok) router.push("/leads");
                else setError(result.error);
              });
            }}
          >
            Delete lead
          </Button>
        )}
        <FormError message={error} />
      </div>
    </Card>
  );
}

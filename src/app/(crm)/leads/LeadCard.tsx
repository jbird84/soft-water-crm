"use client";

import Link from "next/link";
import { formatDay } from "@/lib/dates";
import { formatWindow } from "@/lib/jobs";
import { formatCents } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { completeLeadAction, moveToFollowUpAction } from "@/modules/leads/actions";
import type { LeadView } from "@/modules/leads/types";
import type { Stage } from "@/modules/pipeline/service";
import { AddTaskButton } from "../tasks/TaskControls";
import { NoteActionButton } from "./NoteActionButton";

export function LeadCard({ lead, stage, dragging = false }: { lead: LeadView; stage?: Stage; dragging?: boolean }) {
  const due = lead.money.dueCents;
  const place = [lead.contact.city, lead.contact.state].filter(Boolean).join(", ");

  return (
    <article
      className={`rounded-lg border border-border bg-surface p-3 shadow-sm ${dragging ? "rotate-1 shadow-lg" : "cursor-grab"}`}
    >
      <Link href={`/leads/${lead.id}`} className="block font-semibold text-ink hover:text-brand-strong">
        {lead.contact.name}
      </Link>
      <p className="text-sm text-body">{lead.title}</p>

      <dl className="mt-2 space-y-0.5 text-xs text-muted">
        <div>{formatPhone(lead.contact.phone)}</div>
        {place && <div>{place}</div>}
        {lead.installDate && (
          <div>
            Install {formatDay(lead.installDate)}
            {lead.installTime && `, ${formatWindow(lead.installTime)}`}
          </div>
        )}
        {lead.contractor && <div>Contractor: {lead.contractor.name}</div>}
      </dl>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {lead.arrivedAt && !lead.endedAt && (
          <span className="rounded-full bg-warning-soft px-2 py-0.5 text-xs font-semibold text-warning">Contractor on site</span>
        )}
        {lead.endedAt && <span className="rounded-full bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand-strong">Job ended</span>}
        {due > 0 && (
          <span className="rounded-full bg-warning-soft px-2 py-0.5 text-xs font-semibold text-warning">
            {formatCents(due)} due
          </span>
        )}
        {due === 0 && lead.money.full && lead.money.totalCents > 0 && (
          <span className="rounded-full bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand-strong">Paid</span>
        )}
      </div>

      {!dragging && (
        // Buttons here shouldn't start a drag (pointer or Space/Enter).
        <div
          className="mt-3 flex flex-col gap-1.5 border-t border-border pt-2"
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          {stage?.systemKey === "installed" && (
            <NoteActionButton
              label="Complete Job"
              title={`Complete ${lead.contact.name}'s job`}
              prompt="Notes about the job (required). This moves it to their customer profile."
              confirmLabel="Complete job"
              variant="primary"
              onConfirm={(note) => completeLeadAction(lead.id, note)}
            />
          )}
          <NoteActionButton
            label="Move to Follow-ups"
            title={`Move ${lead.contact.name} to Follow-ups`}
            prompt="Why don't they want service right now? (required)"
            confirmLabel="Move to Follow-ups"
            variant="secondary"
            onConfirm={(note) => moveToFollowUpAction(lead.id, note)}
          />
          <AddTaskButton
            preset={{ contact: { id: lead.contactId, name: lead.contact.name }, lead: { id: lead.id, title: lead.title } }}
            fullWidth
          />
        </div>
      )}
    </article>
  );
}

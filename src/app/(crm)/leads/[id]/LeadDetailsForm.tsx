"use client";

import { useState, useTransition } from "react";
import { addressNeeded } from "@/lib/address";
import { JOB_TYPES, type JobType } from "@/lib/jobs";
import { formatCents } from "@/lib/money";
import { assignContractorAction, updateLeadAction } from "@/modules/leads/actions";
import type { LeadView } from "@/modules/leads/types";
import { Button } from "@/ui/Button";
import { Field, FormError, Input, Select } from "@/ui/Field";

/** A contractor who can take this job; miles is null when the job's area is unknown. */
export type ContractorOption = { id: string; name: string; miles: number | null };

export function LeadDetailsForm({
  lead,
  contractors,
  areaKnown,
  canEditPrice,
}: {
  lead: LeadView;
  contractors: ContractorOption[];
  areaKnown: boolean;
  canEditPrice: boolean;
}) {
  const [title, setTitle] = useState(lead.title);
  const [jobType, setJobType] = useState<JobType | "">(lead.jobType ?? "");
  const [wellWater, setWellWater] = useState(lead.wellWater);
  const [price, setPrice] = useState(lead.money.full ? (lead.money.totalCents / 100).toFixed(2) : "");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();
  // A completed job is finished: shown, but nothing can be changed.
  const done = lead.status === "completed";

  // The assigned contractor may no longer cover the job (or was turned off); keep them listed.
  const assignedElsewhere = lead.contractor && !contractors.some((c) => c.id === lead.contractor?.id);
  const wellNote = lead.wellWater ? " who do well installs" : "";
  // A contractor only gets the job once it's paid in full and the address is complete (the server checks too).
  const addressMissing = addressNeeded(lead.contact, "assigning a contractor");
  const locked = lead.money.dueCents > 0 || Boolean(addressMissing);
  const hint =
    lead.money.dueCents > 0
      ? `Assign a contractor once it's paid in full. ${formatCents(lead.money.dueCents)} still owed.`
      : (addressMissing ??
        (!areaKnown
          ? `Add the customer's ZIP on their profile to only see contractors who cover their area.`
          : contractors.length === 0
            ? `No contractors${wellNote} travel to ${lead.contact.zip}.`
            : `Only contractors${wellNote} who travel to ${lead.contact.zip}, closest first.`));

  return (
    <form
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const result = await updateLeadAction(lead.id, {
            title,
            jobType: jobType || null,
            wellWater,
            price: canEditPrice ? price : undefined,
          });
          setError(result.ok ? null : result.error);
          setSaved(result.ok);
        });
      }}
    >
      {done && <p className="rounded-lg bg-surface-muted px-3 py-2 text-sm text-body sm:col-span-2">This job is completed, so it can&apos;t be changed.</p>}
      <fieldset disabled={done} className="contents">
        <div className="sm:col-span-2">
          <Field label="Job description">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} required />
          </Field>
        </div>
        <Field label="Job type" hint="Shown to the contractor">
          <Select value={jobType} onChange={(e) => setJobType(e.target.value as JobType | "")}>
            <option value="">Pick one</option>
            {(Object.keys(JOB_TYPES) as JobType[]).map((t) => (
              <option key={t} value={t}>
                {JOB_TYPES[t].label}
              </option>
            ))}
          </Select>
        </Field>
        {canEditPrice && (
          <Field label="Price" hint={lead.promoCode ? `Promo ${lead.promoCode} already taken off` : undefined}>
            <Input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" />
          </Field>
        )}
        <Field label="Contractor" hint={hint}>
          <Select
            value={lead.contractor?.id ?? ""}
            disabled={pending || (locked && !lead.contractor)}
            onChange={(e) =>
              startTransition(async () => {
                const result = await assignContractorAction(lead.id, e.target.value || null);
                setError(result.ok ? null : result.error);
              })
            }
          >
            <option value="">Not assigned</option>
            {!locked &&
              contractors.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.miles === null ? c.name : `${c.name} · ${c.miles} mi`}
                </option>
              ))}
            {(assignedElsewhere || locked) && lead.contractor && (
              <option value={lead.contractor.id}>
                {lead.contractor.name}
                {assignedElsewhere && " (doesn't cover this job)"}
              </option>
            )}
          </Select>
        </Field>
        <label className="flex items-center gap-2 self-end pb-2 text-sm text-ink sm:col-span-2">
          <input
            type="checkbox"
            checked={wellWater}
            onChange={(e) => setWellWater(e.target.checked)}
            className="size-4 accent-brand-strong"
          />
          Well water (needs a contractor who does well installs). Save to update the list.
        </label>
      </fieldset>
      {!done && (
        <div className="flex items-center gap-3 sm:col-span-2">
          <Button type="submit" disabled={pending}>
            Save
          </Button>
          {saved && !pending && <span className="text-sm text-brand-strong">Saved.</span>}
          <FormError message={error} />
        </div>
      )}
    </form>
  );
}

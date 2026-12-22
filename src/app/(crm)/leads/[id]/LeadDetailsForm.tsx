"use client";

import { useState, useTransition } from "react";
import type { Contractor } from "@/modules/contractors/service";
import { assignContractorAction, updateLeadAction } from "@/modules/leads/actions";
import type { LeadView } from "@/modules/leads/types";
import { Button } from "@/ui/Button";
import { Field, FormError, Input, Select } from "@/ui/Field";

export function LeadDetailsForm({
  lead,
  contractors,
  canEditPrice,
}: {
  lead: LeadView;
  contractors: Contractor[];
  canEditPrice: boolean;
}) {
  const [title, setTitle] = useState(lead.title);
  const [installDate, setInstallDate] = useState(lead.installDate ?? "");
  const [price, setPrice] = useState(lead.money.full ? (lead.money.totalCents / 100).toFixed(2) : "");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  // The assigned contractor may have been turned off; keep them in the list.
  const options = lead.contractor && !contractors.some((c) => c.id === lead.contractor?.id)
    ? [...contractors, { ...lead.contractor, phone: null, email: null, active: false, appAccess: false, openJobs: 0 }]
    : contractors;

  return (
    <form
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const result = await updateLeadAction(lead.id, {
            title,
            installDate: installDate || null,
            price: canEditPrice ? price : undefined,
          });
          setError(result.ok ? null : result.error);
          setSaved(result.ok);
        });
      }}
    >
      <div className="sm:col-span-2">
        <Field label="Job">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} required />
        </Field>
      </div>
      <Field label="Install date">
        <Input type="date" value={installDate} onChange={(e) => setInstallDate(e.target.value)} />
      </Field>
      {canEditPrice && (
        <Field label="Price" hint={lead.promoCode ? `Promo ${lead.promoCode} already taken off` : undefined}>
          <Input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" />
        </Field>
      )}
      <Field label="Contractor">
        <Select
          value={lead.contractor?.id ?? ""}
          disabled={pending}
          onChange={(e) =>
            startTransition(async () => {
              const result = await assignContractorAction(lead.id, e.target.value || null);
              setError(result.ok ? null : result.error);
            })
          }
        >
          <option value="">Not assigned</option>
          {options.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </Field>
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button type="submit" disabled={pending}>
          Save
        </Button>
        {saved && !pending && <span className="text-sm text-brand-strong">Saved.</span>}
        <FormError message={error} />
      </div>
    </form>
  );
}

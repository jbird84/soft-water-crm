"use client";

import { useState, useTransition } from "react";
import { formatCents } from "@/lib/money";
import type { ActionResult } from "@/lib/result";
import { balanceLinkAction, chargeBalanceAction, recordManualPaymentAction } from "@/modules/leads/actions";
import type { LeadView } from "@/modules/leads/types";
import { Button } from "@/ui/Button";
import { Field, FormError, Input, Select } from "@/ui/Field";
import { Modal } from "@/ui/Modal";
import { Card, CardHeader } from "@/ui/Page";

/**
 * What's owed and how to collect it. Limited users only see the amount due;
 * admins also see the price and what's been paid.
 */
export function MoneyPanel({ lead, canRecord }: { lead: LeadView; canRecord: boolean }) {
  const { money } = lead;
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [cashOpen, setCashOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  const run = <T,>(fn: () => Promise<ActionResult<T>>, after?: (data: T) => void) =>
    startTransition(async () => {
      const result = await fn();
      setError(result.ok ? null : result.error);
      if (result.ok) after?.(result.data);
    });

  return (
    <Card>
      <CardHeader title="Payment" />
      <div className="space-y-4 p-5">
        {money.full && (
          <dl className="space-y-1 text-sm">
            <Row label="Price" value={formatCents(money.totalCents)} />
            {money.discountCents > 0 && <Row label="Discount given" value={`−${formatCents(money.discountCents)}`} />}
            <Row label="Paid" value={formatCents(money.paidCents)} />
          </dl>
        )}
        <div className={`rounded-lg px-4 py-3 ${money.dueCents > 0 ? "bg-warning-soft" : "bg-brand-soft"}`}>
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Still owed</p>
          <p className={`text-2xl font-semibold ${money.dueCents > 0 ? "text-warning" : "text-brand-strong"}`}>
            {money.dueCents > 0 ? formatCents(money.dueCents) : "Nothing"}
          </p>
        </div>

        {money.dueCents > 0 && lead.status === "open" && (
          <div className="space-y-2">
            {canRecord && lead.contact.hasCardOnFile && (
              <Button
                className="w-full"
                disabled={pending}
                onClick={() => {
                  if (confirm(`Charge ${formatCents(money.dueCents)} to the card on file?`)) run(() => chargeBalanceAction(lead.id));
                }}
              >
                Charge card on file
              </Button>
            )}
            <Button variant="secondary" className="w-full" disabled={pending} onClick={() => run(() => balanceLinkAction(lead.id), setLink)}>
              Get a payment link
            </Button>
            {canRecord && (
              <Button variant="ghost" className="w-full" onClick={() => setCashOpen(true)}>
                Record cash or check
              </Button>
            )}
          </div>
        )}

        {link && (
          <div className="space-y-2 rounded-lg border border-border p-3">
            <p className="text-xs text-muted">Text or email this link. It shows up here as paid once they pay.</p>
            <Input readOnly value={link} onFocus={(e) => e.target.select()} />
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                await navigator.clipboard.writeText(link);
                setCopied(true);
              }}
            >
              {copied ? "Copied" : "Copy link"}
            </Button>
          </div>
        )}
        <FormError message={error} />
      </div>

      {cashOpen && <ManualPaymentModal leadId={lead.id} open onClose={() => setCashOpen(false)} />}
    </Card>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-muted">{label}</dt>
      <dd className="font-medium text-ink">{value}</dd>
    </div>
  );
}

function ManualPaymentModal({ leadId, open, onClose }: { leadId: string; open: boolean; onClose: () => void }) {
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"cash" | "check" | "other">("cash");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <Modal open={open} onClose={onClose} title="Record a payment">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          startTransition(async () => {
            const result = await recordManualPaymentAction(leadId, amount, method, note);
            if (result.ok) {
              setAmount("");
              setNote("");
              onClose();
            } else setError(result.error);
          });
        }}
      >
        <div className="grid grid-cols-2 gap-4">
          <Field label="Amount">
            <Input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" required />
          </Field>
          <Field label="Paid by">
            <Select value={method} onChange={(e) => setMethod(e.target.value as typeof method)}>
              <option value="cash">Cash</option>
              <option value="check">Check</option>
              <option value="other">Other</option>
            </Select>
          </Field>
        </div>
        <Field label="Note" hint="Check number, who took it, etc.">
          <Input value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <FormError message={error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            Record payment
          </Button>
        </div>
      </form>
    </Modal>
  );
}

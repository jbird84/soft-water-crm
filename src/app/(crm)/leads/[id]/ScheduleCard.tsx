"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { formatLongDate } from "@/lib/dates";
import { formatWindow, INSTALL_WINDOW_HOURS, timeInputValue } from "@/lib/jobs";
import { scheduleLeadAction } from "@/modules/leads/actions";
import { Button } from "@/ui/Button";
import { Field, FormError, Input, Textarea } from "@/ui/Field";
import { Modal, type Resettable, withReset } from "@/ui/Modal";
import { Card, CardHeader } from "@/ui/Page";

/** When the install happens: a date and the start of a 4-hour window. Changing it needs a reason. */
export const ScheduleCard = withReset(function ScheduleCard({
  leadId,
  installDate,
  installTime,
  contractorName,
  ended,
  addressMissing,
  customerHref,
  reset }: {
  leadId: string;
  installDate: string | null;
  installTime: string | null;
  contractorName: string | null;
  ended: boolean;
  /** Why it can't be scheduled yet: the address isn't complete. */
  addressMissing: string | null;
  customerHref: string;
} & Resettable) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(installDate ?? "");
  const [time, setTime] = useState(timeInputValue(installTime) || "09:00");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const moving = Boolean(installDate);
  const arrival = formatWindow(installTime);

  return (
    <Card>
      <CardHeader
        title="Install"
        actions={
          !ended && (
            <Button size="sm" variant={moving ? "secondary" : "primary"} disabled={Boolean(addressMissing)} onClick={() => setOpen(true)}>
              {moving ? "Reschedule" : "Schedule"}
            </Button>
          )
        }
      />
      <div className="p-5">
        {addressMissing && !ended && (
          <p className="mb-3 rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning">
            {addressMissing}{" "}
            <Link href={customerHref} className="font-semibold underline">
              Open profile
            </Link>
          </p>
        )}
        {installDate ? (
          <>
            <p className="text-lg font-semibold text-ink">{formatLongDate(installDate)}</p>
            <p className="text-sm text-body">{arrival ? `Arrival window ${arrival}` : "No time set. Reschedule to add one."}</p>
          </>
        ) : (
          <p className="text-sm text-muted">Not scheduled yet. The contractor sees the job once it has a date.</p>
        )}
      </div>

      <Modal open={open} onClose={() => reset()} title={moving ? "Reschedule the install" : "Schedule the install"}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            startTransition(async () => {
              const result = await scheduleLeadAction(leadId, date, time, reason);
              if (result.ok) {
                reset();
                setReason("");
              }
              setError(result.ok ? null : result.error);
            });
          }}
        >
          <div className="grid grid-cols-2 gap-4">
            <Field label="Date">
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
            </Field>
            <Field label="Window starts" hint={time ? `${formatWindow(time)} (${INSTALL_WINDOW_HOURS} hours)` : undefined}>
              <Input type="time" value={time} step={900} onChange={(e) => setTime(e.target.value)} required />
            </Field>
          </div>
          {moving && (
            <Field label="Why is it moving?" hint="Saved in the history and sent to the contractor.">
              <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Customer called, needs a later day" required />
            </Field>
          )}
          <p className="text-sm text-muted">
            {contractorName ? `${contractorName} gets a notification and an email.` : "No contractor yet. Whoever you assign gets notified."}
          </p>
          <FormError message={error} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => reset()}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : moving ? "Reschedule" : "Schedule"}
            </Button>
          </div>
        </form>
      </Modal>
    </Card>
  );
});


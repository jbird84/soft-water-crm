"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { isJobType } from "@/lib/jobs";
import { parseDollars } from "@/lib/money";
import { attempt, UserError } from "@/lib/result";
import { cleanEmail } from "@/lib/validate";
import { addNote } from "../activity/service";
import { can } from "../auth/permissions";
import { authorize } from "../auth/viewer";
import { checkZip } from "../geo/service";
import * as payments from "../payments/service";
import * as leads from "./service";

const refreshAll = () => revalidatePath("/", "layout");

export async function moveLeadAction(leadId: string, stageId: string, orderedIds: string[]) {
  return attempt(async () => {
    const viewer = await authorize();
    await leads.moveLead(viewer, leadId, stageId, orderedIds);
    refreshAll();
  });
}

export async function moveToFollowUpAction(leadId: string, note: string) {
  return attempt(async () => {
    const viewer = await authorize();
    await leads.moveToFollowUp(viewer, leadId, note);
    refreshAll();
  });
}

export async function completeLeadAction(leadId: string, note: string) {
  return attempt(async () => {
    const viewer = await authorize();
    await leads.completeLead(viewer, leadId, note);
    refreshAll();
  });
}

export async function reopenLeadAction(leadId: string, stageId: string) {
  return attempt(async () => {
    const viewer = await authorize();
    await leads.reopenLead(viewer, leadId, stageId);
    refreshAll();
  });
}

export async function addLeadNoteAction(leadId: string, body: string) {
  return attempt(async () => {
    const viewer = await authorize();
    const lead = await leads.getLeadRecord(leadId);
    if (!lead) throw new UserError("That lead no longer exists.");
    await addNote({ contactId: lead.contactId, leadId, authorId: viewer.id, body });
    refreshAll();
  });
}

export async function createLeadAction(_prev: unknown, form: FormData) {
  return attempt(async () => {
    const viewer = await authorize();
    const get = (key: string) => String(form.get(key) ?? "").trim();
    // Limited users can add a lead but not set its price; an admin fills it in.
    const price = can(viewer, "money.view") && get("price") ? parseDollars(get("price")) : 0;
    if (price === null) throw new UserError("Enter the price like 2888 or 2,888.00.");

    // Checked here, not in createLead, so a website order is never turned away over a typo.
    const email = cleanEmail(get("email"));
    const zip = await checkZip(get("zip"));
    const birthDate = get("birthDate");
    if (birthDate && !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) throw new UserError("Enter the birthday as a date.");

    const { leadId } = await leads.createLead({
      contact: { name: get("name"), phone: get("phone"), email, address: get("address"), city: get("city"), state: get("state"), zip, birthDate },
      title: get("title"),
      totalCents: price,
      jobType: isJobType(get("jobType")) ? (get("jobType") as leads.NewLead["jobType"]) : null,
      source: "manual",
      authorId: viewer.id,
    });
    refreshAll();
    return leadId;
  });
}

export async function updateLeadAction(
  leadId: string,
  changes: { title?: string; jobType?: string | null; wellWater?: boolean; price?: string },
) {
  return attempt(async () => {
    const viewer = await authorize();
    let totalCents: number | undefined;
    if (changes.price !== undefined) {
      if (!can(viewer, "money.view")) throw new UserError("Only an admin can change the price.");
      const parsed = parseDollars(changes.price);
      if (parsed === null) throw new UserError("Enter the price like 2888 or 2,888.00.");
      totalCents = parsed;
    }
    await leads.updateLead(leadId, {
      title: changes.title,
      jobType: changes.jobType === undefined ? undefined : isJobType(changes.jobType) ? changes.jobType : null,
      wellWater: changes.wellWater === undefined ? undefined : Boolean(changes.wellWater),
      totalCents,
    });
    refreshAll();
  });
}

export async function scheduleLeadAction(leadId: string, date: string, time: string, reason: string) {
  return attempt(async () => {
    const viewer = await authorize();
    await leads.scheduleLead(viewer, leadId, date, time, reason);
    refreshAll();
  });
}

export async function assignContractorAction(leadId: string, contractorId: string | null) {
  return attempt(async () => {
    const viewer = await authorize();
    await leads.assignContractor(viewer, leadId, contractorId || null);
    refreshAll();
  });
}

export async function deleteLeadAction(leadId: string) {
  return attempt(async () => {
    await authorize("leads.delete");
    await leads.deleteLead(leadId);
    refreshAll();
  });
}

// ─── Collecting what's owed ─────────────────────────────────────────────────

export async function chargeBalanceAction(leadId: string) {
  return attempt(async () => {
    const viewer = await authorize("payments.record");
    await payments.chargeBalance(viewer, leadId);
    refreshAll();
  });
}

/** Anyone can make a payment link: it only charges what's owed. */
export async function balanceLinkAction(leadId: string) {
  return attempt(async () => {
    await authorize();
    const h = await headers();
    const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
    return payments.createBalanceLink(leadId, origin);
  });
}

export async function recordManualPaymentAction(leadId: string, amount: string, method: "cash" | "check" | "other", note: string) {
  return attempt(async () => {
    const viewer = await authorize("payments.record");
    const cents = parseDollars(amount);
    if (cents === null) throw new UserError("Enter the amount like 250 or 250.00.");
    await payments.recordManualPayment(viewer, leadId, cents, method, note);
    refreshAll();
  });
}

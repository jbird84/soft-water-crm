import "server-only";
import { db, unwrap } from "@/lib/server/db";
import { formatCents } from "@/lib/money";
import { UserError } from "@/lib/result";
import { stripe } from "@/lib/server/stripe";
import type { Viewer } from "../auth/viewer";
import { getContactRow, saveStripeCard } from "../contacts/service";
import { moveToScheduledIfReady } from "../leads/progress";
import { assertNotCompleted, getLeadRecord } from "../leads/service";

export type PaymentKind = "deposit" | "full" | "balance" | "product" | "other";
export type PaymentMethod = "stripe" | "cash" | "check" | "other";

export type Payment = {
  id: string;
  leadId: string | null;
  amountCents: number;
  kind: PaymentKind;
  method: PaymentMethod;
  note: string | null;
  createdAt: string;
};

export const PAYMENT_KIND_LABELS: Record<PaymentKind, string> = {
  deposit: "Deposit",
  full: "Paid in full",
  balance: "Balance",
  product: "Product",
  other: "Other",
};

/**
 * Records money in. Safe to call twice with the same Stripe payment intent
 * (webhook retries): the second call does nothing and returns false. Moves
 * the lead to Partially Paid or Paid when it's still in Unpaid/Partially Paid,
 * and on to Scheduled when it's also assigned and the address is complete.
 */
export async function recordPayment(p: {
  contactId: string;
  leadId: string | null;
  amountCents: number;
  kind: PaymentKind;
  method: PaymentMethod;
  stripePaymentIntentId?: string | null;
  note?: string | null;
  recordedBy?: string | null;
}): Promise<boolean> {
  const saved = unwrap(
    await db().rpc("crm_record_payment", {
      p_contact_id: p.contactId,
      p_lead_id: p.leadId,
      p_amount_cents: p.amountCents,
      p_kind: p.kind,
      p_method: p.method,
      p_stripe_payment_intent_id: p.stripePaymentIntentId ?? null,
      p_note: p.note ?? null,
      p_recorded_by: p.recordedBy ?? null,
    }),
  ) as boolean;
  if (saved && p.leadId) await moveToScheduledIfReady({ leadId: p.leadId }, p.recordedBy ?? null);
  return saved;
}

export async function listPaymentsForContact(contactId: string): Promise<Payment[]> {
  const rows = unwrap(
    await db().from("payments").select("*").eq("contact_id", contactId).order("created_at", { ascending: false }),
  ) as { id: string; lead_id: string | null; amount_cents: number; kind: PaymentKind; method: PaymentMethod; note: string | null; created_at: string }[];
  return rows.map((r) => ({
    id: r.id,
    leadId: r.lead_id,
    amountCents: r.amount_cents,
    kind: r.kind,
    method: r.method,
    note: r.note,
    createdAt: r.created_at,
  }));
}

/** Cash or check handed over in person. */
export async function recordManualPayment(viewer: Viewer, leadId: string, amountCents: number, method: PaymentMethod, note: string) {
  const lead = await getLeadRecord(leadId);
  if (!lead) throw new UserError("That lead no longer exists.");
  assertNotCompleted(lead);
  if (!Number.isInteger(amountCents) || amountCents <= 0) throw new UserError("Enter the amount received.");
  await recordPayment({
    contactId: lead.contactId,
    leadId,
    amountCents,
    kind: lead.paidCents === 0 && amountCents < lead.totalCents ? "deposit" : "balance",
    method,
    note: note.trim() || null,
    recordedBy: viewer.id,
  });
}

/** Charges what's still owed to the card saved at checkout. */
export async function chargeBalance(viewer: Viewer, leadId: string) {
  const lead = await getLeadRecord(leadId);
  if (!lead) throw new UserError("That lead no longer exists.");
  assertNotCompleted(lead);
  const due = lead.totalCents - lead.paidCents;
  if (due <= 0) throw new UserError("Nothing is owed on this lead.");

  const contact = await getContactRow(lead.contactId);
  if (!contact?.stripe_customer_id || !contact.stripe_payment_method_id) {
    throw new UserError("There's no card on file. Send them a payment link instead.");
  }

  let intent;
  try {
    intent = await stripe().paymentIntents.create({
      amount: due,
      currency: "usd",
      customer: contact.stripe_customer_id,
      payment_method: contact.stripe_payment_method_id,
      off_session: true,
      confirm: true,
      description: `${lead.title}: balance`,
      metadata: { source: "crm", crmLeadId: lead.id, kind: "balance" },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    throw new UserError(`The card was declined${message ? ` (${message})` : ""}. Send them a payment link instead.`);
  }
  if (intent.status !== "succeeded") {
    throw new UserError("The card needs the customer to approve the charge. Send them a payment link instead.");
  }

  await recordPayment({
    contactId: lead.contactId,
    leadId,
    amountCents: due,
    kind: "balance",
    method: "stripe",
    stripePaymentIntentId: intent.id,
    note: `Charged card on file: ${formatCents(due)}`,
    recordedBy: viewer.id,
  });
}

/**
 * A Stripe Checkout link for what's still owed, to text or email the
 * customer. The Stripe webhook records it when they pay.
 */
export async function createBalanceLink(leadId: string, origin: string): Promise<string> {
  const lead = await getLeadRecord(leadId);
  if (!lead) throw new UserError("That lead no longer exists.");
  assertNotCompleted(lead);
  const due = lead.totalCents - lead.paidCents;
  if (due <= 0) throw new UserError("Nothing is owed on this lead.");
  const contact = await getContactRow(lead.contactId);

  const session = await stripe().checkout.sessions.create({
    mode: "payment",
    line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: due, product_data: { name: `${lead.title}: balance` } } }],
    ...(contact?.stripe_customer_id
      ? { customer: contact.stripe_customer_id }
      : { customer_email: contact?.email ?? undefined, customer_creation: "always" as const }),
    payment_intent_data: { setup_future_usage: "off_session" },
    success_url: `${origin}/paid`,
    metadata: { source: "crm", crmLeadId: lead.id, kind: "balance" },
  });
  if (!session.url) throw new Error("Stripe didn't return a checkout link");
  return session.url;
}

/**
 * Handles a finished Stripe Checkout (from the website order or a CRM
 * balance link): saves the card for later and records the payment.
 */
export async function handleCheckoutCompleted(sessionId: string) {
  const session = await stripe().checkout.sessions.retrieve(sessionId, { expand: ["payment_intent"] });
  if (session.payment_status !== "paid") return;

  const leadId = session.metadata?.crmLeadId;
  if (!leadId) return; // Not a CRM lead (e.g. made before the CRM existed)
  const lead = await getLeadRecord(leadId);
  if (!lead) return;

  const intent = typeof session.payment_intent === "object" ? session.payment_intent : null;
  const customerId = typeof session.customer === "string" ? session.customer : session.customer?.id;
  const paymentMethodId = typeof intent?.payment_method === "string" ? intent.payment_method : (intent?.payment_method?.id ?? null);
  if (customerId) await saveStripeCard(lead.contactId, customerId, paymentMethodId);

  if (!session.amount_total) return;
  // Website orders say deposit or full in payMode; CRM links set kind.
  const kind: PaymentKind =
    session.metadata?.kind === "balance" ? "balance" : session.metadata?.payMode === "full" ? "full" : "deposit";
  await recordPayment({
    contactId: lead.contactId,
    leadId,
    amountCents: session.amount_total,
    kind,
    method: "stripe",
    stripePaymentIntentId: intent?.id ?? session.id,
  });
}

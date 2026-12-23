import "server-only";
import { db, unwrap } from "@/lib/server/db";
import { UserError } from "@/lib/result";

/** The timeline on a lead and a customer: notes plus everything that happened. */
export type ActivityKind = "note" | "created" | "stage" | "follow_up" | "reopened" | "completed" | "payment" | "assigned" | "product" | "job" | "rescheduled";

export type Activity = {
  id: string;
  kind: ActivityKind;
  body: string;
  leadId: string | null;
  authorName: string | null;
  createdAt: string;
};

type Row = {
  id: string;
  kind: ActivityKind;
  body: string;
  lead_id: string | null;
  created_at: string;
  author: { name: string } | null;
  contractor: { name: string } | null;
};

const SELECT = "id, kind, body, lead_id, created_at, author:crm_users(name), contractor:contractors(name)";

const toActivity = (r: Row): Activity => ({
  id: r.id,
  kind: r.kind,
  body: r.body,
  leadId: r.lead_id,
  authorName: r.author?.name ?? r.contractor?.name ?? null,
  createdAt: r.created_at,
});

export async function logActivity(entry: {
  contactId: string;
  leadId?: string | null;
  authorId?: string | null;
  /** Set instead of authorId when it came from the contractor app. */
  contractorId?: string | null;
  kind: ActivityKind;
  body: string;
  /** When it happened, if not now (the app may send it later). */
  at?: string;
}) {
  unwrap(
    await db().from("activity").insert({
      contact_id: entry.contactId,
      lead_id: entry.leadId ?? null,
      author_id: entry.authorId ?? null,
      contractor_id: entry.contractorId ?? null,
      kind: entry.kind,
      body: entry.body,
      ...(entry.at && { created_at: entry.at }),
    }),
  );
}

export async function addNote(entry: { contactId: string; leadId?: string | null; authorId: string; body: string }) {
  const body = entry.body.trim();
  if (!body) throw new UserError("Write a note first.");
  await logActivity({ ...entry, kind: "note", body });
}

export async function listForContact(contactId: string): Promise<Activity[]> {
  const rows = unwrap(
    await db().from("activity").select(SELECT).eq("contact_id", contactId).order("created_at", { ascending: false }),
  );
  return (rows as unknown as Row[]).map(toActivity);
}

export async function listForLead(leadId: string): Promise<Activity[]> {
  const rows = unwrap(
    await db().from("activity").select(SELECT).eq("lead_id", leadId).order("created_at", { ascending: false }),
  );
  return (rows as unknown as Row[]).map(toActivity);
}

import "server-only";
import { missingAddress } from "@/lib/address";
import { db, unwrap } from "@/lib/server/db";
import { logActivity } from "../activity/service";
import { listStages } from "../pipeline/service";

type Row = {
  id: string;
  contact_id: string;
  stage_id: string;
  total_cents: number;
  paid_cents: number;
  contact: { address: string | null; city: string | null; state: string | null; zip: string | null };
};

/**
 * A job moves itself to Scheduled the moment it has a contractor, is paid
 * in full and the customer's full address is in, from any column before
 * Scheduled. Called after each of those can change: assigning, a payment,
 * an address edit. Leads in Scheduled or later stay put.
 */
export async function moveToScheduledIfReady(filter: { leadId: string } | { contactId: string }, authorId: string | null = null) {
  let query = db()
    .from("leads")
    .select("id, contact_id, stage_id, total_cents, paid_cents, contact:contacts(address, city, state, zip)")
    .eq("status", "open")
    .not("contractor_id", "is", null);
  query = "leadId" in filter ? query.eq("id", filter.leadId) : query.eq("contact_id", filter.contactId);
  const rows = unwrap(await query) as unknown as Row[];
  const ready = rows.filter((r) => r.paid_cents >= r.total_cents && missingAddress(r.contact).length === 0);
  if (ready.length === 0) return;

  const stages = await listStages();
  const scheduled = stages.find((s) => s.systemKey === "scheduled");
  if (!scheduled) return;
  for (const lead of ready) {
    const from = stages.find((s) => s.id === lead.stage_id);
    if (!from || from.position >= scheduled.position) continue;
    const position = unwrap(await db().rpc("crm_next_position", { p_stage_id: scheduled.id })) as number;
    unwrap(await db().from("leads").update({ stage_id: scheduled.id, position }).eq("id", lead.id).eq("stage_id", lead.stage_id));
    await logActivity({
      contactId: lead.contact_id,
      leadId: lead.id,
      authorId,
      kind: "stage",
      body: `Moved from ${from.name} to ${scheduled.name}: contractor assigned, paid in full and full address in`,
    });
  }
}

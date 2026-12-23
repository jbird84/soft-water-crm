import "server-only";
import { db, unwrap } from "@/lib/server/db";
import { UserError } from "@/lib/result";
import { logActivity } from "../activity/service";
import type { Viewer } from "../auth/viewer";
import { contractorsForJob, type JobNeeds } from "../contractors/service";
import { toContact, upsertContact, type ContactInput, type ContactRow } from "../contacts/service";
import { listStages, stageBySystemKey, type Stage } from "../pipeline/service";
import { leadMoney, type LeadRecord, type LeadStatus, type LeadView } from "./types";

type LeadRow = {
  id: string;
  contact_id: string;
  status: LeadStatus;
  stage_id: string;
  position: number;
  title: string;
  total_cents: number;
  paid_cents: number;
  discount_cents: number;
  pay_mode: "deposit" | "full" | null;
  promo_code: string | null;
  install_date: string | null;
  well_water: boolean;
  contractor_id: string | null;
  source: "website" | "manual";
  closed_at: string | null;
  close_note: string | null;
  created_at: string;
};

type JoinedRow = LeadRow & { contact: ContactRow; contractor: { id: string; name: string } | null };

const SELECT_JOINED = "*, contact:contacts(*), contractor:contractors(id, name)";

export function toRecord(r: LeadRow): LeadRecord {
  return {
    id: r.id,
    contactId: r.contact_id,
    status: r.status,
    stageId: r.stage_id,
    position: r.position,
    title: r.title,
    totalCents: r.total_cents,
    paidCents: r.paid_cents,
    discountCents: r.discount_cents,
    payMode: r.pay_mode,
    promoCode: r.promo_code,
    installDate: r.install_date,
    wellWater: r.well_water,
    contractorId: r.contractor_id,
    source: r.source,
    closedAt: r.closed_at,
    closeNote: r.close_note,
    createdAt: r.created_at,
  };
}

function toView(r: JoinedRow, viewer: Viewer): LeadView {
  const contact = toContact(r.contact);
  return {
    id: r.id,
    contactId: r.contact_id,
    status: r.status,
    stageId: r.stage_id,
    title: r.title,
    installDate: r.install_date,
    wellWater: r.well_water,
    promoCode: r.promo_code,
    source: r.source,
    closedAt: r.closed_at,
    closeNote: r.close_note,
    createdAt: r.created_at,
    money: leadMoney(toRecord(r), viewer),
    contact: {
      name: contact.name,
      phone: contact.phone,
      email: contact.email,
      address: contact.address,
      city: contact.city,
      state: contact.state,
      zip: contact.zip,
      birthDate: contact.birthDate,
      hasCardOnFile: contact.hasCardOnFile,
    },
    contractor: r.contractor,
  };
}

// ─── Reads ──────────────────────────────────────────────────────────────────

export async function getBoard(viewer: Viewer): Promise<{ stages: Stage[]; leads: LeadView[] }> {
  const [stages, rows] = await Promise.all([
    listStages(),
    db().from("leads").select(SELECT_JOINED).eq("status", "open").order("position"),
  ]);
  return { stages, leads: (unwrap(rows) as unknown as JoinedRow[]).map((r) => toView(r, viewer)) };
}

export async function getLead(id: string, viewer: Viewer): Promise<LeadView | null> {
  const { data } = await db().from("leads").select(SELECT_JOINED).eq("id", id).maybeSingle();
  return data ? toView(data as unknown as JoinedRow, viewer) : null;
}

export async function getLeadRecord(id: string): Promise<LeadRecord | null> {
  const { data } = await db().from("leads").select("*").eq("id", id).maybeSingle();
  return data ? toRecord(data as LeadRow) : null;
}

/** Follow-ups tab, most recently lost first. */
export async function listFollowUps(viewer: Viewer, search = ""): Promise<LeadView[]> {
  const rows = unwrap(
    await db().from("leads").select(SELECT_JOINED).eq("status", "follow_up").order("closed_at", { ascending: false }).limit(500),
  ) as unknown as JoinedRow[];
  const views = rows.map((r) => toView(r, viewer));
  const term = search.trim().toLowerCase();
  if (!term) return views;
  const digits = term.replace(/\D/g, "");
  return views.filter(
    (l) =>
      l.contact.name.toLowerCase().includes(term) ||
      l.title.toLowerCase().includes(term) ||
      (l.closeNote ?? "").toLowerCase().includes(term) ||
      (digits.length >= 3 && l.contact.phone.includes(digits)),
  );
}

/** Every lead a contact has ever had, newest first. */
export async function listLeadsForContact(contactId: string, viewer: Viewer): Promise<LeadView[]> {
  const rows = unwrap(
    await db().from("leads").select(SELECT_JOINED).eq("contact_id", contactId).order("created_at", { ascending: false }),
  ) as unknown as JoinedRow[];
  return rows.map((r) => toView(r, viewer));
}

/** Scheduled installs between two dates (inclusive), soonest first; lost jobs left out. */
export async function listInstalls(viewer: Viewer, from: string, to: string): Promise<LeadView[]> {
  const rows = unwrap(
    await db()
      .from("leads")
      .select(SELECT_JOINED)
      .neq("status", "follow_up")
      .gte("install_date", from)
      .lte("install_date", to)
      .order("install_date"),
  ) as unknown as JoinedRow[];
  return rows.map((r) => toView(r, viewer));
}

// ─── Writes ─────────────────────────────────────────────────────────────────

export type NewLead = {
  contact: ContactInput;
  title: string;
  totalCents: number;
  discountCents?: number;
  payMode?: "deposit" | "full" | null;
  promoCode?: string | null;
  installDate?: string | null;
  source: "website" | "manual";
  authorId?: string | null;
};

/** Adds a lead to the bottom of Unpaid, creating or reusing the contact by phone. */
export async function createLead(input: NewLead): Promise<{ leadId: string; contactId: string }> {
  const title = input.title.trim();
  if (!title) throw new UserError("Say what the job is.");
  if (!Number.isInteger(input.totalCents) || input.totalCents < 0) throw new UserError("Enter a valid price.");

  const contactId = await upsertContact(input.contact);
  const unpaid = await stageBySystemKey("unpaid");
  const position = unwrap(await db().rpc("crm_next_position", { p_stage_id: unpaid.id })) as number;

  const row = unwrap(
    await db()
      .from("leads")
      .insert({
        contact_id: contactId,
        stage_id: unpaid.id,
        position,
        title,
        total_cents: input.totalCents,
        discount_cents: input.discountCents ?? 0,
        pay_mode: input.payMode ?? null,
        promo_code: input.promoCode || null,
        install_date: input.installDate || null,
        source: input.source,
      })
      .select("id")
      .single(),
  ) as { id: string };

  await logActivity({
    contactId,
    leadId: row.id,
    authorId: input.authorId,
    kind: "created",
    body: input.source === "website" ? `New website order: ${title}` : `Lead added: ${title}`,
  });
  return { leadId: row.id, contactId };
}

/**
 * Drag and drop: puts the lead in a column. orderedIds is that column's lead
 * ids, top to bottom, after the drop (including the moved lead).
 */
export async function moveLead(viewer: Viewer, leadId: string, stageId: string, orderedIds: string[]) {
  const lead = await getLeadRecord(leadId);
  if (!lead || lead.status !== "open") throw new UserError("That lead isn't on the board anymore. Reload the page.");
  if (!orderedIds.includes(leadId)) throw new UserError("Couldn't save the move. Reload the page.");

  const stages = await listStages();
  const target = stages.find((s) => s.id === stageId);
  if (!target) throw new UserError("That stage no longer exists. Reload the page.");

  await Promise.all(
    orderedIds.map(async (id, index) => {
      const patch = id === leadId ? { stage_id: stageId, position: index + 1 } : { position: index + 1 };
      unwrap(await db().from("leads").update(patch).eq("id", id).eq("status", "open"));
    }),
  );

  if (lead.stageId !== stageId) {
    const from = stages.find((s) => s.id === lead.stageId)?.name ?? "another stage";
    await logActivity({ contactId: lead.contactId, leadId, authorId: viewer.id, kind: "stage", body: `Moved from ${from} to ${target.name}` });
  }
}

export async function moveToFollowUp(viewer: Viewer, leadId: string, note: string) {
  if (!note.trim()) throw new UserError("Add a note saying why before moving it to Follow-ups.");
  unwrap(await db().rpc("crm_move_to_follow_up", { p_lead_id: leadId, p_note: note, p_author: viewer.id }));
}

export async function completeLead(viewer: Viewer, leadId: string, note: string) {
  if (!note.trim()) throw new UserError("Add a note about the job before completing it.");
  const { error } = await db().rpc("crm_complete_lead", { p_lead_id: leadId, p_note: note, p_author: viewer.id });
  if (error?.message.includes("Installed")) throw new UserError("Only a lead in Installed can be completed.");
  if (error) throw new Error(error.message);
}

export async function reopenLead(viewer: Viewer, leadId: string, stageId: string) {
  unwrap(await db().rpc("crm_reopen_lead", { p_lead_id: leadId, p_stage_id: stageId, p_author: viewer.id }));
}

export type LeadChanges = {
  title?: string;
  installDate?: string | null;
  wellWater?: boolean;
  totalCents?: number;
};

export async function updateLead(leadId: string, changes: LeadChanges) {
  const patch: Partial<LeadRow> = {};
  if (changes.title !== undefined) {
    if (!changes.title.trim()) throw new UserError("Say what the job is.");
    patch.title = changes.title.trim();
  }
  if (changes.installDate !== undefined) patch.install_date = changes.installDate || null;
  if (changes.wellWater !== undefined) patch.well_water = changes.wellWater;
  if (changes.totalCents !== undefined) {
    if (!Number.isInteger(changes.totalCents) || changes.totalCents < 0) throw new UserError("Enter a valid price.");
    patch.total_cents = changes.totalCents;
  }
  unwrap(await db().from("leads").update(patch).eq("id", leadId));
}

export async function assignContractor(viewer: Viewer, leadId: string, contractorId: string | null) {
  const lead = await getLeadRecord(leadId);
  if (!lead) throw new UserError("That lead no longer exists.");
  if (contractorId && contractorId !== lead.contractorId) {
    const { matches } = await contractorsForJob(await jobNeeds(lead));
    if (!matches.some((m) => m.contractor.id === contractorId)) {
      throw new UserError("That contractor doesn't cover this job's area, or doesn't do well installs.");
    }
  }
  unwrap(await db().from("leads").update({ contractor_id: contractorId }).eq("id", leadId));

  let body = "Unassigned the contractor";
  if (contractorId) {
    const { data } = await db().from("contractors").select("name").eq("id", contractorId).single();
    body = `Assigned to ${data?.name ?? "a contractor"}`;
  }
  await logActivity({ contactId: lead.contactId, leadId, authorId: viewer.id, kind: "assigned", body });
}

/** Where the job is and whether it's on well water: what decides who can take it. */
export async function jobNeeds(lead: Pick<LeadRecord, "contactId" | "wellWater">): Promise<JobNeeds> {
  const { data } = await db().from("contacts").select("zip").eq("id", lead.contactId).maybeSingle();
  return { zip: data?.zip ?? null, wellWater: lead.wellWater };
}

export async function deleteLead(leadId: string) {
  const { count } = await db().from("payments").select("id", { count: "exact", head: true }).eq("lead_id", leadId);
  if (count) throw new UserError("This lead has payments on it, so it can't be deleted. Move it to Follow-ups instead.");
  unwrap(await db().from("leads").delete().eq("id", leadId));
}

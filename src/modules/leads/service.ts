import "server-only";
import { after } from "next/server";
import { addressNeeded, missingAddress, type AddressParts } from "@/lib/address";
import { formatDay } from "@/lib/dates";
import { formatWindow, isJobType, jobTypeFromTitle, type JobType } from "@/lib/jobs";
import { formatCents } from "@/lib/money";
import { db, unwrap } from "@/lib/server/db";
import { UserError } from "@/lib/result";
import { logActivity } from "../activity/service";
import type { Viewer } from "../auth/viewer";
import { contractorsForJob, type JobNeeds } from "../contractors/service";
import { jobSnapshot, notifyContractor, type JobChange } from "../notify/jobs";
import { toContact, upsertContact, type ContactInput, type ContactRow } from "../contacts/service";
import { listStages, stageBySystemKey, type Stage } from "../pipeline/service";
import { moveToScheduledIfReady } from "./progress";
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
  install_time: string | null;
  job_type: JobType | null;
  well_water: boolean;
  contractor_id: string | null;
  arrived_at: string | null;
  ended_at: string | null;
  source: "website" | "manual";
  closed_at: string | null;
  close_note: string | null;
  created_at: string;
};

type JoinedRow = LeadRow & { contact: ContactRow; contractor: { id: string; name: string } | null };

const SELECT_JOINED = "*, contact:contacts(*), contractor:contractors!leads_contractor_id_fkey(id, name)";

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
    installTime: r.install_time,
    jobType: r.job_type,
    wellWater: r.well_water,
    contractorId: r.contractor_id,
    arrivedAt: r.arrived_at,
    endedAt: r.ended_at,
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
    installTime: r.install_time,
    jobType: r.job_type,
    wellWater: r.well_water,
    arrivedAt: r.arrived_at,
    endedAt: r.ended_at,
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

/** A completed job is finished: nothing about it can be changed (notes and tasks can still be added). */
export function assertNotCompleted(lead: Pick<LeadRecord, "status">) {
  if (lead.status === "completed") throw new UserError("This job is completed, so it can't be changed.");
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
      .order("install_date")
      .order("install_time", { nullsFirst: false }),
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
  /** Read from the title when not given */
  jobType?: JobType | null;
  source: "website" | "manual";
  authorId?: string | null;
};

/** Adds a lead to the bottom of Unpaid, creating or reusing the contact by phone. */
export async function createLead(input: NewLead): Promise<{ leadId: string; contactId: string }> {
  const title = input.title.trim();
  if (!title) throw new UserError("Say what the job is.");
  if (!Number.isInteger(input.totalCents) || input.totalCents < 0) throw new UserError("Enter a valid price.");

  const contactId = await upsertContact(input.contact);
  // A date only counts once the full address is in; until then it's just what the customer asked for.
  const askedFor = input.installDate || null;
  const installDate = askedFor && missingAddress(await contactAddress(contactId)).length === 0 ? askedFor : null;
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
        install_date: installDate,
        job_type: input.jobType ?? jobTypeFromTitle(title),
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
    body:
      (input.source === "website" ? `New website order: ${title}` : `Lead added: ${title}`) +
      (askedFor && !installDate ? `. Customer asked for an install on ${formatDay(askedFor)}; schedule it once their full address is in.` : ""),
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
  const lead = await getLeadRecord(leadId);
  unwrap(await db().rpc("crm_move_to_follow_up", { p_lead_id: leadId, p_note: note, p_author: viewer.id }));
  if (lead && onContractorsList(lead)) tellContractor(lead.contractorId, leadId, "removed");
}

// ─── Telling the contractor ─────────────────────────────────────────────────

/** A job shows in the contractor app once it's assigned and has a date, until it's ended. */
function onContractorsList(lead: Pick<LeadRecord, "contractorId" | "installDate" | "endedAt">): lead is LeadRecord & { contractorId: string } {
  return Boolean(lead.contractorId && lead.installDate && !lead.endedAt);
}

/** Push + email after the response goes out, so the CRM doesn't wait on them. */
function tellContractor(contractorId: string, leadId: string, change: JobChange, reason?: string) {
  after(async () => {
    const job = await jobSnapshot(leadId);
    if (job) await notifyContractor(contractorId, job, change, reason);
  });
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
  jobType?: JobType | null;
  wellWater?: boolean;
  totalCents?: number;
};

export async function updateLead(leadId: string, changes: LeadChanges) {
  const lead = await getLeadRecord(leadId);
  if (!lead) throw new UserError("That lead no longer exists.");
  assertNotCompleted(lead);
  const patch: Partial<LeadRow> = {};
  if (changes.title !== undefined) {
    if (!changes.title.trim()) throw new UserError("Say what the job is.");
    patch.title = changes.title.trim();
  }
  if (changes.jobType !== undefined) {
    if (changes.jobType !== null && !isJobType(changes.jobType)) throw new UserError("Pick what the job is.");
    patch.job_type = changes.jobType;
  }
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
  assertNotCompleted(lead);
  if (contractorId && contractorId !== lead.contractorId) {
    // A contractor only gets the job once it's paid in full and the address is complete.
    const dueCents = lead.totalCents - lead.paidCents;
    if (dueCents > 0) throw new UserError(`This job isn't paid in full yet (${formatCents(dueCents)} still owed). Assign a contractor once it's paid.`);
    const needed = addressNeeded(await contactAddress(lead.contactId), "assigning a contractor");
    if (needed) throw new UserError(needed);
    const { matches } = await contractorsForJob(await jobNeeds(lead));
    if (!matches.some((m) => m.contractor.id === contractorId)) {
      throw new UserError("That contractor doesn't cover this job's area, or doesn't do well installs.");
    }
  }
  if (contractorId === lead.contractorId) return;
  // A new contractor starts the job fresh.
  unwrap(await db().from("leads").update({ contractor_id: contractorId, arrived_at: null }).eq("id", leadId));
  if (onContractorsList(lead)) tellContractor(lead.contractorId, leadId, "removed");
  if (contractorId && lead.installDate && !lead.endedAt) tellContractor(contractorId, leadId, "new");

  let body = "Unassigned the contractor";
  if (contractorId) {
    const { data } = await db().from("contractors").select("name").eq("id", contractorId).single();
    body = `Assigned to ${data?.name ?? "a contractor"}`;
  }
  await logActivity({ contactId: lead.contactId, leadId, authorId: viewer.id, kind: "assigned", body });
  if (contractorId) await moveToScheduledIfReady({ leadId }, viewer.id);
}

/**
 * Sets or changes the install date and the start of its 4-hour window.
 * Changing an existing date needs a reason; the contractor is told either way.
 */
export async function scheduleLead(viewer: Viewer, leadId: string, date: string, time: string, reason: string) {
  const lead = await getLeadRecord(leadId);
  if (!lead || lead.status === "follow_up") throw new UserError("That job isn't on the board anymore. Reload the page.");
  assertNotCompleted(lead);
  if (lead.endedAt) throw new UserError("The contractor already ended this job.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new UserError("Pick the install date.");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new UserError("Pick when the 4-hour window starts.");
  const needed = addressNeeded(await contactAddress(lead.contactId), "scheduling");
  if (needed) throw new UserError(needed);

  const next = { install_date: date, install_time: `${time}:00` };
  const sameAsBefore = lead.installDate === date && lead.installTime?.slice(0, 5) === time;
  if (sameAsBefore) return;
  const moving = Boolean(lead.installDate);
  if (moving && !reason.trim()) throw new UserError("Say why it's being rescheduled.");

  // Rescheduled: the contractor starts over on the new day.
  unwrap(await db().from("leads").update({ ...next, arrived_at: null }).eq("id", leadId));

  const label = (d: string, t: string | null) => [formatDay(d), formatWindow(t)].filter(Boolean).join(", ");
  const body = moving
    ? `Rescheduled from ${label(lead.installDate!, lead.installTime)} to ${label(date, time)}. Reason: ${reason.trim()}`
    : `Scheduled for ${label(date, time)}`;
  await logActivity({ contactId: lead.contactId, leadId, authorId: viewer.id, kind: "rescheduled", body });

  if (lead.contractorId) tellContractor(lead.contractorId, leadId, moving ? "rescheduled" : "new", moving ? reason.trim() : undefined);
}

/** The customer's address, to check it's complete before scheduling or assigning. */
async function contactAddress(contactId: string): Promise<AddressParts> {
  const { data } = await db().from("contacts").select("address, city, state, zip").eq("id", contactId).maybeSingle();
  return data ?? { address: null, city: null, state: null, zip: null };
}

/** Where the job is and whether it's on well water: what decides who can take it. */
export async function jobNeeds(lead: Pick<LeadRecord, "contactId" | "wellWater">): Promise<JobNeeds> {
  const { data } = await db().from("contacts").select("zip").eq("id", lead.contactId).maybeSingle();
  return { zip: data?.zip ?? null, wellWater: lead.wellWater };
}

export async function deleteLead(leadId: string) {
  const existing = await getLeadRecord(leadId);
  if (existing) assertNotCompleted(existing);
  const { count } = await db().from("payments").select("id", { count: "exact", head: true }).eq("lead_id", leadId);
  if (count) throw new UserError("This lead has payments on it, so it can't be deleted. Move it to Follow-ups instead.");
  const [lead, job] = await Promise.all([getLeadRecord(leadId), jobSnapshot(leadId)]);
  unwrap(await db().from("leads").delete().eq("id", leadId));
  if (lead && job && onContractorsList(lead)) {
    const contractorId = lead.contractorId;
    after(() => notifyContractor(contractorId, job, "removed"));
  }
}

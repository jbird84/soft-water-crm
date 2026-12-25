import "server-only";
import { todayIn } from "@/lib/dates";
import type { JobType } from "@/lib/jobs";
import { db, unwrap } from "@/lib/server/db";
import { UserError } from "@/lib/result";
import { logActivity } from "../activity/service";
import { getSettings } from "../settings/service";
import type { CrewMember } from "./auth";

/**
 * Everything the contractor app reads and writes. A contractor only ever
 * sees their own jobs, and never anything about money.
 *
 * Writes come from the phone's outbox, maybe long after they happened (no
 * signal in a basement), so each one carries when it happened and an id
 * from the phone, and sending it twice saves it once.
 */

export type CrewJob = {
  id: string;
  customerName: string;
  phone: string;
  address: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  installDate: string;
  installTime: string | null;
  jobType: JobType | null;
  title: string;
  wellWater: boolean;
  arrivedAt: string | null;
  endedAt: string | null;
  photos: { start: number; end: number };
  notes: { id: string; body: string; writtenAt: string }[];
};

type JobRow = {
  id: string;
  title: string;
  job_type: JobType | null;
  install_date: string;
  install_time: string | null;
  well_water: boolean;
  arrived_at: string | null;
  ended_at: string | null;
  contact: { first_name: string; last_name: string; phone: string; address: string | null; city: string | null; state: string | null; zip: string | null };
  job_photos: { kind: "start" | "end"; contractor_id: string | null }[];
  contractor_notes: { id: string; body: string; written_at: string; contractor_id: string | null }[];
};

const JOB_SELECT =
  "id, title, job_type, install_date, install_time, well_water, arrived_at, ended_at, " +
  "contact:contacts(first_name, last_name, phone, address, city, state, zip), " +
  "job_photos(kind, contractor_id), contractor_notes(id, body, written_at, contractor_id)";

function toJob(r: JobRow, me: string): CrewJob {
  const mine = <T extends { contractor_id: string | null }>(list: T[]) => list.filter((x) => x.contractor_id === me);
  const photos = mine(r.job_photos);
  return {
    id: r.id,
    customerName: [r.contact.first_name, r.contact.last_name].filter(Boolean).join(" ") || "Customer",
    phone: r.contact.phone,
    address: r.contact.address,
    city: r.contact.city,
    state: r.contact.state,
    zip: r.contact.zip,
    installDate: r.install_date,
    installTime: r.install_time,
    jobType: r.job_type,
    title: r.title,
    wellWater: r.well_water,
    arrivedAt: r.arrived_at,
    endedAt: r.ended_at,
    photos: { start: photos.filter((p) => p.kind === "start").length, end: photos.filter((p) => p.kind === "end").length },
    notes: mine(r.contractor_notes)
      .map((n) => ({ id: n.id, body: n.body, writtenAt: n.written_at }))
      .sort((a, b) => a.writtenAt.localeCompare(b.writtenAt)),
  };
}

export type CrewData = {
  me: { name: string; imagePath: string | null };
  today: string;
  timeZone: string;
  jobs: CrewJob[];
  /** Every job they've finished, for My Stats: date and type only. */
  finished: { date: string; type: JobType | null }[];
};

/** A job a contractor finished, for their stats and their page in the CRM. */
export type FinishedJob = {
  id: string;
  title: string;
  jobType: JobType | null;
  installDate: string | null;
  arrivedAt: string | null;
  finishedAt: string;
  /** The day it was finished, in the business's time zone. */
  date: string;
  contact: { id: string; name: string; city: string | null };
  photos: number;
};

type FinishedRow = {
  id: string;
  title: string;
  job_type: JobType | null;
  install_date: string | null;
  arrived_at: string | null;
  ended_at: string | null;
  closed_at: string | null;
  contact: { id: string; first_name: string; last_name: string; city: string | null };
  job_photos: { count: number }[];
};

/**
 * Jobs a contractor finished, oldest first: ended in the app, or marked
 * completed in the CRM while they were on it.
 */
export async function listFinishedJobs(contractorId: string, timeZone: string): Promise<FinishedJob[]> {
  const rows = unwrap(
    await db()
      .from("leads")
      .select("id, title, job_type, install_date, arrived_at, ended_at, closed_at, contact:contacts(id, first_name, last_name, city), job_photos(count)")
      .or(`ended_by.eq.${contractorId},and(contractor_id.eq.${contractorId},status.eq.completed)`),
  ) as unknown as FinishedRow[];
  return rows
    .map((r) => {
      const finishedAt = r.ended_at ?? r.closed_at ?? r.install_date ?? "";
      return {
        id: r.id,
        title: r.title,
        jobType: r.job_type,
        installDate: r.install_date,
        arrivedAt: r.arrived_at,
        finishedAt,
        date: finishedAt.length > 10 ? todayIn(timeZone, new Date(finishedAt)) : finishedAt,
        contact: { id: r.contact.id, name: [r.contact.first_name, r.contact.last_name].filter(Boolean).join(" ") || "Customer", city: r.contact.city },
        photos: r.job_photos[0]?.count ?? 0,
      };
    })
    .filter((j) => j.date)
    .sort((a, b) => a.finishedAt.localeCompare(b.finishedAt));
}

/** A job on a contractor's list that they haven't finished, for their page in the CRM. */
export type AssignedJob = {
  id: string;
  title: string;
  jobType: JobType | null;
  installDate: string | null;
  installTime: string | null;
  arrivedAt: string | null;
  contact: { id: string; name: string; city: string | null };
};

export async function listAssignedJobs(contractorId: string): Promise<AssignedJob[]> {
  const rows = unwrap(
    await db()
      .from("leads")
      .select("id, title, job_type, install_date, install_time, arrived_at, contact:contacts(id, first_name, last_name, city)")
      .eq("contractor_id", contractorId)
      .eq("status", "open")
      .is("ended_at", null)
      .order("install_date", { ascending: true, nullsFirst: false }),
  ) as unknown as (Omit<FinishedRow, "ended_at" | "closed_at" | "job_photos"> & { install_time: string | null })[];
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    jobType: r.job_type,
    installDate: r.install_date,
    installTime: r.install_time,
    arrivedAt: r.arrived_at,
    contact: { id: r.contact.id, name: [r.contact.first_name, r.contact.last_name].filter(Boolean).join(" ") || "Customer", city: r.contact.city },
  }));
}

export async function getCrewData(me: CrewMember): Promise<CrewData> {
  const { time_zone } = await getSettings();
  // Finished jobs leave the phone entirely: only counts stay, for My Stats.
  const [open, finished] = await Promise.all([
    db()
      .from("leads")
      .select(JOB_SELECT)
      .eq("contractor_id", me.id)
      .eq("status", "open")
      .is("ended_at", null)
      .not("install_date", "is", null),
    listFinishedJobs(me.id, time_zone),
  ]);
  const jobs = (unwrap(open) as unknown as JobRow[])
    .map((r) => toJob(r, me.id))
    .sort((a, b) => a.installDate.localeCompare(b.installDate) || (a.installTime ?? "").localeCompare(b.installTime ?? ""));

  return {
    me: { name: me.name, imagePath: me.imagePath },
    today: todayIn(time_zone),
    timeZone: time_zone,
    jobs,
    finished: finished.map((j) => ({ date: j.date, type: j.jobType })),
  };
}

// ─── Writes from the app ────────────────────────────────────────────────────

/** Thrown when the office changed the job (unassigned, moved, finished). Retrying won't help. */
export class JobChangedError extends UserError {
  constructor() {
    super("This job was changed by the office. Call the office if you have questions.");
  }
}

type OwnJob = { id: string; contact_id: string; ended_at: string | null };

/** The job, if it's assigned to them and still on the board. */
async function ownJob(me: CrewMember, leadId: string): Promise<OwnJob> {
  const { data } = await db()
    .from("leads")
    .select("id, contact_id, ended_at")
    .eq("id", leadId)
    .eq("contractor_id", me.id)
    .eq("status", "open")
    .maybeSingle();
  if (!data) throw new JobChangedError();
  return data as OwnJob;
}

/** A time from the phone, kept within reason (not in the future, not ancient). */
function happenedAt(at: string): string {
  const t = Date.parse(at);
  const now = Date.now();
  if (Number.isNaN(t) || t > now || t < now - 30 * 86_400_000) return new Date(now).toISOString();
  return new Date(t).toISOString();
}

export async function markArrived(me: CrewMember, leadId: string, at: string) {
  const job = await ownJob(me, leadId);
  const when = happenedAt(at);
  const updated = unwrap(
    await db().from("leads").update({ arrived_at: when }).eq("id", leadId).is("arrived_at", null).select("id"),
  ) as { id: string }[];
  if (updated.length) {
    await logActivity({ contactId: job.contact_id, leadId, contractorId: me.id, kind: "job", body: `${me.name} started the job`, at: when });
  }
}

const PHOTO_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export async function savePhoto(me: CrewMember, photo: { id: string; leadId: string; kind: "start" | "end"; at: string; file: File }) {
  const { data: saved } = await db().from("job_photos").select("id").eq("id", photo.id).maybeSingle();
  if (saved) return;

  const job = await ownJob(me, photo.leadId);
  if (job.ended_at) throw new JobChangedError();
  const ext = PHOTO_TYPES[photo.file.type];
  if (!ext) throw new UserError("That photo type isn't supported. Take the photo again.");
  if (photo.file.size > 10 * 1024 * 1024) throw new UserError("That photo is too big. Take it again.");

  const path = `${photo.leadId}/${photo.id}.${ext}`;
  const upload = await db().storage.from("job-photos").upload(path, photo.file, { contentType: photo.file.type, upsert: true });
  if (upload.error) throw new Error(upload.error.message);

  const when = happenedAt(photo.at);
  const insert = await db()
    .from("job_photos")
    .insert({ id: photo.id, lead_id: photo.leadId, contractor_id: me.id, kind: photo.kind, path, taken_at: when });
  if (insert.error) {
    if (insert.error.code === "23505") return; // the same photo, sent twice at once
    throw new Error(insert.error.message);
  }
  await logActivity({
    contactId: job.contact_id,
    leadId: photo.leadId,
    contractorId: me.id,
    kind: "job",
    body: `${me.name} uploaded ${photo.kind === "start" ? "a start" : "an end"} photo`,
    at: when,
  });
}

export async function saveNote(me: CrewMember, note: { id: string; leadId: string; at: string; body: string }) {
  const body = note.body.trim();
  if (!body) return;
  const { data: saved } = await db().from("contractor_notes").select("id").eq("id", note.id).maybeSingle();
  if (saved) return;

  const job = await ownJob(me, note.leadId);
  const when = happenedAt(note.at);
  const insert = await db().from("contractor_notes").insert({
    id: note.id,
    contact_id: job.contact_id,
    lead_id: note.leadId,
    contractor_id: me.id,
    body: body.slice(0, 5000),
    written_at: when,
  });
  if (insert.error) {
    if (insert.error.code === "23505") return;
    throw new Error(insert.error.message);
  }
  await logActivity({ contactId: job.contact_id, leadId: note.leadId, contractorId: me.id, kind: "job", body: `${me.name} left a note`, at: when });
}

export async function endJob(me: CrewMember, leadId: string, at: string) {
  const { error } = await db().rpc("crm_end_job", { p_lead_id: leadId, p_contractor_id: me.id, p_at: happenedAt(at) });
  if (!error) return;
  if (error.message.includes("not_your_job")) throw new JobChangedError();
  if (error.message.includes("photos_missing")) throw new UserError("Take a start photo and an end photo before ending the job.");
  throw new Error(error.message);
}

// ─── For the CRM ────────────────────────────────────────────────────────────

export type JobPhoto = {
  id: string;
  kind: "start" | "end";
  url: string;
  takenAt: string;
  contractorName: string | null;
  leadId: string;
  job: string;
};

type PhotoRow = {
  id: string;
  kind: "start" | "end";
  path: string;
  taken_at: string;
  lead_id: string;
  contractor: { name: string } | null;
  lead: { title: string } | null;
};

/**
 * Job photos with links that work for an hour (the bucket is private):
 * one job's (leadId) or every job of one customer's (contactId).
 */
export async function listJobPhotos(filter: { leadId: string } | { contactId: string }): Promise<JobPhoto[]> {
  let query = db()
    .from("job_photos")
    .select("id, kind, path, taken_at, lead_id, contractor:contractors(name), lead:leads!inner(title, contact_id)");
  query = "leadId" in filter ? query.eq("lead_id", filter.leadId) : query.eq("lead.contact_id", filter.contactId);
  const rows = unwrap(await query.order("taken_at")) as unknown as PhotoRow[];
  if (!rows.length) return [];
  const { data: signed } = await db()
    .storage.from("job-photos")
    .createSignedUrls(rows.map((r) => r.path), 60 * 60);
  return rows.flatMap((r, i) => {
    const url = signed?.[i]?.signedUrl;
    return url
      ? [{ id: r.id, kind: r.kind, url, takenAt: r.taken_at, contractorName: r.contractor?.name ?? null, leadId: r.lead_id, job: r.lead?.title ?? "Job" }]
      : [];
  });
}

export type ContractorNote = { id: string; body: string; writtenAt: string; contractorName: string | null; leadId: string | null; job: string | null };

/** The Contractor Notes section on a customer's profile, newest first. */
export async function listContractorNotes(contactId: string): Promise<ContractorNote[]> {
  const rows = unwrap(
    await db()
      .from("contractor_notes")
      .select("id, body, written_at, lead_id, contractor:contractors(name), lead:leads(title)")
      .eq("contact_id", contactId)
      .order("written_at", { ascending: false }),
  ) as unknown as { id: string; body: string; written_at: string; lead_id: string | null; contractor: { name: string } | null; lead: { title: string } | null }[];
  return rows.map((r) => ({
    id: r.id,
    body: r.body,
    writtenAt: r.written_at,
    contractorName: r.contractor?.name ?? null,
    leadId: r.lead_id,
    job: r.lead?.title ?? null,
  }));
}

import "server-only";
import { db, unwrap } from "@/lib/server/db";
import { toE164 } from "@/lib/phone";
import { cleanEmail } from "@/lib/validate";
import { UserError } from "@/lib/result";
import { lookupZip, milesBetween } from "../geo/service";

/**
 * Contractors get assigned jobs on the Leads board. They can't sign in to the
 * CRM; with appAccess they sign in to the contractor app (/crew) with their
 * email and a password an admin sets. Each one covers the area within
 * radiusMiles of their home ZIP.
 */
export type Contractor = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  imagePath: string | null;
  zip: string | null;
  city: string | null;
  state: string | null;
  radiusMiles: number | null;
  wellInstalls: boolean;
  active: boolean;
  appAccess: boolean;
  openJobs: number;
};

type Row = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  image_path: string | null;
  zip: string | null;
  city: string | null;
  state: string | null;
  latitude: number | null;
  longitude: number | null;
  radius_miles: number | null;
  well_installs: boolean;
  active: boolean;
  auth_user_id: string | null;
  leads: { count: number }[];
};

const toContractor = (r: Row): Contractor => ({
  id: r.id,
  name: r.name,
  phone: r.phone,
  email: r.email,
  imagePath: r.image_path,
  zip: r.zip,
  city: r.city,
  state: r.state,
  radiusMiles: r.radius_miles,
  wellInstalls: r.well_installs,
  active: r.active,
  appAccess: Boolean(r.auth_user_id),
  openJobs: r.leads[0]?.count ?? 0,
});

async function listRows({ activeOnly = false } = {}): Promise<Row[]> {
  let query = db().from("contractors").select("*, leads!leads_contractor_id_fkey(count)").eq("leads.status", "open");
  if (activeOnly) query = query.eq("active", true);
  return unwrap(await query.order("name")) as unknown as Row[];
}

export async function listContractors({ activeOnly = false } = {}): Promise<Contractor[]> {
  return (await listRows({ activeOnly })).map(toContractor);
}

export async function getContractor(id: string): Promise<Contractor | null> {
  const { data, error } = await db().from("contractors").select("*, leads!leads_contractor_id_fkey(count)").eq("leads.status", "open").eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? toContractor(data as unknown as Row) : null;
}

export async function getContractorImage(id: string): Promise<string | null> {
  const { data } = await db().from("contractors").select("image_path").eq("id", id).maybeSingle();
  return data?.image_path ?? null;
}

// ─── Who can take a job ─────────────────────────────────────────────────────

export type JobNeeds = { zip: string | null; wellWater: boolean };

export type ContractorMatch = { contractor: Contractor; miles: number | null };

/**
 * Active contractors who can do this job, closest first: the job's ZIP is
 * inside their travel radius, and for well water they do well installs.
 * areaKnown is false when the job's ZIP is missing or unknown; then only the
 * well-water rule applies.
 */
export async function contractorsForJob(job: JobNeeds): Promise<{ matches: ContractorMatch[]; areaKnown: boolean }> {
  const [rows, place] = await Promise.all([listRows({ activeOnly: true }), job.zip ? lookupZip(job.zip) : null]);
  const matches: ContractorMatch[] = [];
  for (const r of rows) {
    if (job.wellWater && !r.well_installs) continue;
    if (!place) {
      matches.push({ contractor: toContractor(r), miles: null });
      continue;
    }
    if (r.latitude === null || r.longitude === null || r.radius_miles === null) continue;
    const miles = milesBetween(place, { latitude: r.latitude, longitude: r.longitude });
    if (miles <= r.radius_miles) matches.push({ contractor: toContractor(r), miles: Math.round(miles) });
  }
  matches.sort((a, b) => (a.miles ?? 0) - (b.miles ?? 0) || a.contractor.name.localeCompare(b.contractor.name));
  return { matches, areaKnown: Boolean(place) };
}

// ─── Writes ─────────────────────────────────────────────────────────────────

export type ContractorInput = {
  name: string;
  phone: string;
  email: string;
  zip: string;
  radiusMiles: number;
  wellInstalls: boolean;
};

async function clean(input: ContractorInput) {
  const name = input.name.trim();
  if (!name) throw new UserError("Enter the contractor's name.");
  let phone: string | null = null;
  if (input.phone.trim()) {
    phone = toE164(input.phone);
    if (!phone) throw new UserError("Enter a 10-digit phone number, or leave it blank.");
  }
  if (!Number.isInteger(input.radiusMiles) || input.radiusMiles < 1 || input.radiusMiles > 500) {
    throw new UserError("Enter how many miles they'll travel, from 1 to 500.");
  }
  const place = await lookupZip(input.zip);
  if (!place) throw new UserError("We couldn't find that ZIP code. Check it and try again.");

  return {
    name,
    phone,
    email: cleanEmail(input.email),
    zip: place.zip,
    city: place.city,
    state: place.state,
    latitude: place.latitude,
    longitude: place.longitude,
    radius_miles: input.radiusMiles,
    well_installs: input.wellInstalls,
  };
}

/** image: the new photo's path, null to remove it, undefined to leave it. */
export async function addContractor(input: ContractorInput, image?: string | null): Promise<string> {
  const row = unwrap(await db().from("contractors").insert({ ...(await clean(input)), image_path: image ?? null }).select("id").single()) as {
    id: string;
  };
  return row.id;
}

export async function updateContractor(id: string, input: ContractorInput & { active: boolean }, image?: string | null) {
  const patch = { ...(await clean(input)), active: input.active, ...(image !== undefined && { image_path: image }) };
  const login = await appLogin(id);
  // Their app sign-in is their email, so the two change together.
  if (login && patch.email !== login.email) {
    if (!patch.email) throw new UserError("They sign in to the app with their email. Turn off app access first to remove it.");
    const { error } = await db().auth.admin.updateUserById(login.authUserId, { email: patch.email, email_confirm: true });
    if (error) throw new UserError(emailTakenMessage(error.message));
  }
  unwrap(await db().from("contractors").update(patch).eq("id", id));
}

/** Their jobs stay; they just show as unassigned. Returns their photo's path to clean up. */
export async function deleteContractor(id: string): Promise<string | null> {
  const image = await getContractorImage(id);
  const login = await appLogin(id);
  unwrap(await db().from("contractors").delete().eq("id", id));
  if (login) await db().auth.admin.deleteUser(login.authUserId);
  return image;
}

// ─── Contractor app sign-in ─────────────────────────────────────────────────

export const MIN_PASSWORD = 8;

async function appLogin(id: string): Promise<{ authUserId: string; email: string | null } | null> {
  const { data } = await db().from("contractors").select("auth_user_id, email").eq("id", id).maybeSingle();
  return data?.auth_user_id ? { authUserId: data.auth_user_id, email: data.email } : null;
}

const emailTakenMessage = (message: string) =>
  /already|registered|exists/i.test(message)
    ? "That email already has a login (maybe a CRM user). Give the contractor a different email."
    : "Couldn't save their app sign-in. Try again.";

/**
 * Turns on app access with this password, or sets a new password if they
 * already have it (an admin resetting a forgotten one).
 */
export async function setAppPassword(id: string, password: string) {
  if (password.length < MIN_PASSWORD) throw new UserError(`Use a password of at least ${MIN_PASSWORD} characters.`);
  const { data: contractor } = await db().from("contractors").select("email, auth_user_id").eq("id", id).maybeSingle();
  if (!contractor) throw new UserError("That contractor no longer exists.");
  if (!contractor.email) throw new UserError("Add their email first. It's what they sign in with.");

  if (contractor.auth_user_id) {
    const { error } = await db().auth.admin.updateUserById(contractor.auth_user_id, { password });
    if (error) throw new Error(error.message);
    return;
  }
  const { data, error } = await db().auth.admin.createUser({ email: contractor.email, password, email_confirm: true });
  if (error || !data.user) throw new UserError(emailTakenMessage(error?.message ?? ""));
  const linked = await db().from("contractors").update({ auth_user_id: data.user.id }).eq("id", id);
  if (linked.error) {
    await db().auth.admin.deleteUser(data.user.id);
    throw new Error(linked.error.message);
  }
}

/** Takes away app access: their login and notifications go; their jobs and notes stay. */
export async function removeAppAccess(id: string) {
  const login = await appLogin(id);
  if (!login) return;
  unwrap(await db().from("push_subscriptions").delete().eq("contractor_id", id));
  const { error } = await db().auth.admin.deleteUser(login.authUserId);
  if (error) throw new Error(error.message);
  // auth_user_id clears itself (on delete set null); this covers a login already gone.
  unwrap(await db().from("contractors").update({ auth_user_id: null }).eq("id", id));
}

/** For the invite email. */
export async function getContractorContact(id: string): Promise<{ name: string; email: string | null; appAccess: boolean } | null> {
  const { data } = await db().from("contractors").select("name, email, auth_user_id").eq("id", id).maybeSingle();
  return data ? { name: data.name, email: data.email, appAccess: Boolean(data.auth_user_id) } : null;
}

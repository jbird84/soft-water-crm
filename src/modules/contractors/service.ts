import "server-only";
import { db, unwrap } from "@/lib/server/db";
import { toE164 } from "@/lib/phone";
import { UserError } from "@/lib/result";
import { lookupZip, milesBetween } from "../geo/service";

/**
 * Contractors get assigned jobs on the Leads board. They can't sign in to the
 * CRM; the contractor app (later) will use appAccess. Each one covers the
 * area within radiusMiles of their home ZIP.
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
  let query = db().from("contractors").select("*, leads(count)").eq("leads.status", "open");
  if (activeOnly) query = query.eq("active", true);
  return unwrap(await query.order("name")) as unknown as Row[];
}

export async function listContractors({ activeOnly = false } = {}): Promise<Contractor[]> {
  return (await listRows({ activeOnly })).map(toContractor);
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
    email: input.email.trim().toLowerCase() || null,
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
export async function addContractor(input: ContractorInput, image?: string | null) {
  unwrap(await db().from("contractors").insert({ ...(await clean(input)), image_path: image ?? null }));
}

export async function updateContractor(id: string, input: ContractorInput & { active: boolean }, image?: string | null) {
  const patch = { ...(await clean(input)), active: input.active, ...(image !== undefined && { image_path: image }) };
  unwrap(await db().from("contractors").update(patch).eq("id", id));
}

/** Their jobs stay; they just show as unassigned. Returns their photo's path to clean up. */
export async function deleteContractor(id: string): Promise<string | null> {
  const image = await getContractorImage(id);
  unwrap(await db().from("contractors").delete().eq("id", id));
  return image;
}

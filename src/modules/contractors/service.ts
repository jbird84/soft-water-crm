import "server-only";
import { db, unwrap } from "@/lib/server/db";
import { toE164 } from "@/lib/phone";
import { UserError } from "@/lib/result";

/**
 * Contractors get assigned jobs on the Leads board. They can't sign in to the
 * CRM; the contractor app (later) will use appAccess.
 */
export type Contractor = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  active: boolean;
  appAccess: boolean;
  openJobs: number;
};

type Row = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  active: boolean;
  auth_user_id: string | null;
  leads: { count: number }[];
};

export async function listContractors({ activeOnly = false } = {}): Promise<Contractor[]> {
  let query = db().from("contractors").select("*, leads(count)").eq("leads.status", "open");
  if (activeOnly) query = query.eq("active", true);
  const rows = unwrap(await query.order("name")) as unknown as Row[];
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    phone: r.phone,
    email: r.email,
    active: r.active,
    appAccess: Boolean(r.auth_user_id),
    openJobs: r.leads[0]?.count ?? 0,
  }));
}

export type ContractorInput = { name: string; phone: string; email: string };

function clean(input: ContractorInput) {
  const name = input.name.trim();
  if (!name) throw new UserError("Enter the contractor's name.");
  let phone: string | null = null;
  if (input.phone.trim()) {
    phone = toE164(input.phone);
    if (!phone) throw new UserError("Enter a 10-digit phone number, or leave it blank.");
  }
  const email = input.email.trim().toLowerCase() || null;
  return { name, phone, email };
}

export async function addContractor(input: ContractorInput) {
  unwrap(await db().from("contractors").insert(clean(input)));
}

export async function updateContractor(id: string, input: ContractorInput & { active: boolean }) {
  unwrap(await db().from("contractors").update({ ...clean(input), active: input.active }).eq("id", id));
}

/** Their jobs stay; they just show as unassigned. */
export async function deleteContractor(id: string) {
  unwrap(await db().from("contractors").delete().eq("id", id));
}

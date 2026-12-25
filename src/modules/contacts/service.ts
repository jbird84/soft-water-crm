import "server-only";
import { db, unwrap } from "@/lib/server/db";
import { toE164 } from "@/lib/phone";
import { UserError } from "@/lib/result";
import { cleanEmail } from "@/lib/validate";
import { checkZip } from "../geo/service";
import { moveToScheduledIfReady } from "../leads/progress";

/**
 * Contacts are people, one per phone number. A contact appears on the
 * Customers tab once a job of theirs is scheduled (customerSince).
 */
export type Contact = {
  id: string;
  phone: string;
  firstName: string;
  lastName: string;
  name: string;
  email: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  birthDate: string | null;
  customerSince: string | null;
  hasCardOnFile: boolean;
  createdAt: string;
};

export type ContactRow = {
  id: string;
  phone: string;
  first_name: string;
  last_name: string;
  email: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  birth_date: string | null;
  customer_since: string | null;
  stripe_customer_id: string | null;
  stripe_payment_method_id: string | null;
  created_at: string;
};

export function toContact(r: ContactRow): Contact {
  return {
    id: r.id,
    phone: r.phone,
    firstName: r.first_name,
    lastName: r.last_name,
    name: [r.first_name, r.last_name].filter(Boolean).join(" ") || "No name",
    email: r.email,
    address: r.address,
    city: r.city,
    state: r.state,
    zip: r.zip,
    birthDate: r.birth_date,
    customerSince: r.customer_since,
    hasCardOnFile: Boolean(r.stripe_customer_id && r.stripe_payment_method_id),
    createdAt: r.created_at,
  };
}

export type ContactInput = {
  name: string;
  phone: string;
  email?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  zip?: string | null;
  birthDate?: string | null;
};

/**
 * Finds the contact with this phone, or creates one. Details given here fill
 * in or update the existing record; blank ones never erase what's there.
 * This is what keeps a repeat customer on one profile.
 */
export async function upsertContact(input: ContactInput): Promise<string> {
  const phone = toE164(input.phone);
  if (!phone) throw new UserError("Enter a 10-digit phone number.");

  const [firstName, ...rest] = input.name.trim().split(/\s+/);
  const details: Record<string, string> = {};
  const set = (column: string, value?: string | null) => {
    if (value?.trim()) details[column] = value.trim();
  };
  set("first_name", firstName);
  set("last_name", rest.join(" "));
  set("email", input.email?.toLowerCase());
  set("address", input.address);
  set("city", input.city);
  set("state", input.state);
  set("zip", input.zip);
  set("birth_date", input.birthDate);

  const row = unwrap(
    await db().from("contacts").upsert({ phone, ...details }, { onConflict: "phone" }).select("id").single(),
  ) as { id: string };
  return row.id;
}

export async function getContactRow(id: string): Promise<ContactRow | null> {
  const { data } = await db().from("contacts").select("*").eq("id", id).maybeSingle();
  return data as ContactRow | null;
}

export async function getContact(id: string): Promise<Contact | null> {
  const row = await getContactRow(id);
  return row && toContact(row);
}

export async function updateContact(id: string, changes: Partial<ContactInput>) {
  const patch: Record<string, string | null> = {};
  if (changes.phone !== undefined) {
    const phone = toE164(changes.phone);
    if (!phone) throw new UserError("Enter a 10-digit phone number.");
    patch.phone = phone;
  }
  if (changes.name !== undefined) {
    const [firstName, ...rest] = changes.name.trim().split(/\s+/);
    patch.first_name = firstName ?? "";
    patch.last_name = rest.join(" ");
  }
  if (changes.birthDate !== undefined) {
    const date = changes.birthDate?.trim() || null;
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new UserError("Enter the birthday as a date.");
    patch.birth_date = date;
  }
  if (changes.email !== undefined) patch.email = cleanEmail(changes.email);
  if (changes.zip !== undefined) patch.zip = await checkZip(changes.zip);
  const optional = { address: changes.address, city: changes.city, state: changes.state };
  for (const [column, value] of Object.entries(optional)) {
    if (value !== undefined) patch[column] = value?.trim() || null;
  }

  const { error } = await db().from("contacts").update(patch).eq("id", id);
  if (error?.code === "23505") throw new UserError("Another contact already has that phone number.");
  if (error) throw new Error(error.message);
  // A complete address may be the last thing a job was waiting on.
  await moveToScheduledIfReady({ contactId: id });
}

export async function saveStripeCard(id: string, customerId: string, paymentMethodId: string | null) {
  const patch: Record<string, string> = { stripe_customer_id: customerId };
  if (paymentMethodId) patch.stripe_payment_method_id = paymentMethodId;
  unwrap(await db().from("contacts").update(patch).eq("id", id));
}

/** Customers tab: contacts with a scheduled or completed job, newest first. */
export async function listCustomers(search: string): Promise<Contact[]> {
  let query = db().from("contacts").select("*").not("customer_since", "is", null);
  const term = search.trim().replace(/[%,()]/g, "");
  if (term) {
    const digits = term.replace(/\D/g, "");
    const filters = [`first_name.ilike.%${term}%`, `last_name.ilike.%${term}%`, `email.ilike.%${term}%`, `city.ilike.%${term}%`];
    if (digits.length >= 3) filters.push(`phone.like.%${digits}%`);
    query = query.or(filters.join(","));
  }
  const rows = unwrap(await query.order("customer_since", { ascending: false }).limit(200)) as ContactRow[];
  return rows.map(toContact);
}

/** Anyone in the CRM (not just customers), for picking who something is about. */
export async function searchContacts(search: string): Promise<{ id: string; name: string; phone: string }[]> {
  const term = search.trim().replace(/[%,()]/g, "");
  if (term.length < 2) return [];
  const digits = term.replace(/\D/g, "");
  const filters = [`first_name.ilike.%${term}%`, `last_name.ilike.%${term}%`, `email.ilike.%${term}%`];
  if (digits.length >= 3) filters.push(`phone.like.%${digits}%`);
  // "Jane Smith" matches on first and last name together.
  const [first, last] = term.split(/\s+/);
  if (last) filters.push(`and(first_name.ilike.${first}%,last_name.ilike.${last}%)`);
  const rows = unwrap(await db().from("contacts").select("*").or(filters.join(",")).order("first_name").limit(8)) as ContactRow[];
  return rows.map(toContact).map((c) => ({ id: c.id, name: c.name, phone: c.phone }));
}

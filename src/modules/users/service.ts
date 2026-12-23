import "server-only";
import { db, unwrap } from "@/lib/server/db";
import { UserError } from "@/lib/result";
import type { Role } from "../auth/permissions";
import type { Viewer } from "../auth/viewer";
import { cleanEmail } from "@/lib/validate";

export type CrmUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  imagePath: string | null;
  createdAt: string;
};

type Row = { id: string; name: string; email: string; role: Role; active: boolean; image_path: string | null; created_at: string };

const toUser = (r: Row): CrmUser => ({
  id: r.id,
  name: r.name,
  email: r.email,
  role: r.role,
  active: r.active,
  imagePath: r.image_path,
  createdAt: r.created_at,
});

export async function listUsers(): Promise<CrmUser[]> {
  const rows = unwrap(await db().from("crm_users").select("*").order("name"));
  return (rows as Row[]).map(toUser);
}

export async function createUser(input: { name: string; email: string; role: Role; password: string; image?: string | null }) {
  const name = input.name.trim();
  if (!name) throw new UserError("Enter a name.");
  const email = cleanEmail(input.email, true) as string;
  if (input.password.length < 10) throw new UserError("Use a temporary password of at least 10 characters.");

  const { data, error } = await db().auth.admin.createUser({ email, password: input.password, email_confirm: true });
  if (error || !data.user) {
    throw new UserError(error?.message.includes("already") ? "That email already has an account." : "Couldn't create the account.");
  }

  const insert = await db().from("crm_users").insert({ id: data.user.id, name, email, role: input.role, image_path: input.image ?? null });
  if (insert.error) {
    await db().auth.admin.deleteUser(data.user.id);
    throw new Error(insert.error.message);
  }
}

/** The CRM must always keep at least one active admin. */
async function assertKeepsAnAdmin(changingId: string) {
  const admins = unwrap(await db().from("crm_users").select("id").eq("role", "admin").eq("active", true)) as { id: string }[];
  if (admins.every((a) => a.id === changingId)) {
    throw new UserError("There has to be at least one active admin.");
  }
}

export async function updateUser(viewer: Viewer, id: string, changes: { name?: string; role?: Role; active?: boolean }) {
  const current = unwrap(await db().from("crm_users").select("*").eq("id", id).single()) as Row;
  const losingAdmin =
    current.role === "admin" && current.active && (changes.role === "limited" || changes.active === false);
  if (losingAdmin) await assertKeepsAnAdmin(id);
  if (id === viewer.id && changes.active === false) throw new UserError("You can't turn off your own account.");

  const patch: Partial<Row> = {};
  if (changes.name !== undefined) {
    if (!changes.name.trim()) throw new UserError("Name can't be empty.");
    patch.name = changes.name.trim();
  }
  if (changes.role !== undefined) patch.role = changes.role;
  if (changes.active !== undefined) patch.active = changes.active;
  unwrap(await db().from("crm_users").update(patch).eq("id", id));
}

export async function getUserImage(id: string): Promise<string | null> {
  const { data } = await db().from("crm_users").select("image_path").eq("id", id).maybeSingle();
  return data?.image_path ?? null;
}

/** null removes the photo. */
export async function setUserImage(id: string, image: string | null) {
  unwrap(await db().from("crm_users").update({ image_path: image }).eq("id", id));
}

export async function setPassword(id: string, password: string) {
  if (password.length < 10) throw new UserError("Use a password of at least 10 characters.");
  const { error } = await db().auth.admin.updateUserById(id, { password });
  if (error) throw new Error(error.message);
}

/** Returns the deleted user's photo path, to clean up. */
export async function deleteUser(viewer: Viewer, id: string): Promise<string | null> {
  if (id === viewer.id) throw new UserError("You can't delete your own account.");
  await assertKeepsAnAdmin(id);
  const image = await getUserImage(id);
  // Deleting the login removes the crm_users row too (on delete cascade).
  const { error } = await db().auth.admin.deleteUser(id);
  if (error) throw new Error(error.message);
  return image;
}

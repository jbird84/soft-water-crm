import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { authClient } from "@/lib/server/auth-client";
import { db } from "@/lib/server/db";
import { UserError } from "@/lib/result";
import { can, type Permission, type Role } from "./permissions";

/** The signed-in CRM user. */
export type Viewer = {
  id: string;
  name: string;
  email: string;
  role: Role;
  imagePath: string | null;
};

/**
 * The signed-in, active CRM user, or null. Cached per request, so pages and
 * actions can call it as often as they like.
 */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  // Verifies the sign-in token's signature locally, without a trip to Supabase.
  const { data } = await (await authClient()).auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) return null;

  const { data: row } = await db()
    .from("crm_users")
    .select("id, name, email, role, active, image_path")
    .eq("id", userId)
    .maybeSingle();
  if (!row?.active) return null;

  return { id: row.id, name: row.name, email: row.email, role: row.role, imagePath: row.image_path };
});

/** For pages: the viewer, or off to the sign-in page. */
export async function requireViewer(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  return viewer;
}

/** For actions: the viewer, checked for a permission when one is given. */
export async function authorize(permission?: Permission): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) throw new UserError("Your session ended. Sign in again.");
  if (permission && !can(viewer, permission)) {
    throw new UserError("Only an admin can do that.");
  }
  return viewer;
}

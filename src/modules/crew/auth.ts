import "server-only";
import { cache } from "react";
import { authClient } from "@/lib/server/auth-client";
import { db } from "@/lib/server/db";

/** The contractor signed in to the contractor app. */
export type CrewMember = { id: string; name: string; email: string | null; imagePath: string | null };

/**
 * The signed-in, active contractor, or null. A CRM user's login doesn't
 * count here, and a contractor's login doesn't work in the CRM (getViewer
 * only accepts crm_users).
 */
export const getCrewMember = cache(async (): Promise<CrewMember | null> => {
  const { data } = await (await authClient()).auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) return null;

  const { data: row } = await db()
    .from("contractors")
    .select("id, name, email, image_path, active")
    .eq("auth_user_id", userId)
    .maybeSingle();
  if (!row?.active) return null;
  return { id: row.id, name: row.name, email: row.email, imagePath: row.image_path };
});

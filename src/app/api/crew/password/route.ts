/** POST /api/crew/password { current, next }: the contractor changes their own password. */
import { createClient } from "@supabase/supabase-js";
import { db } from "@/lib/server/db";
import { env } from "@/lib/server/env";
import { UserError } from "@/lib/result";
import { MIN_PASSWORD } from "@/modules/contractors/service";
import { crewRoute } from "../respond";

export async function POST(req: Request) {
  return crewRoute(async (me) => {
    const { current, next } = (await req.json().catch(() => ({}))) as { current?: string; next?: string };
    if (!me.email) throw new UserError("Your account has no email. Call the office.");
    if (!next || next.length < MIN_PASSWORD) throw new UserError(`Use a new password of at least ${MIN_PASSWORD} characters.`);

    // Check the current password without touching this phone's sign-in.
    const check = createClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("NEXT_PUBLIC_SUPABASE_ANON_KEY"), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await check.auth.signInWithPassword({ email: me.email, password: current ?? "" });
    if (error || !data.user) throw new UserError("Your current password isn't right.");
    await check.auth.signOut();

    const update = await db().auth.admin.updateUserById(data.user.id, { password: next });
    if (update.error) throw new Error(update.error.message);
  });
}

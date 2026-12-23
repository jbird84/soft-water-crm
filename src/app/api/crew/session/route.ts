/** POST /api/crew/session { email, password } signs a contractor in to the app; DELETE signs them out. */
import { NextResponse } from "next/server";
import { authClient } from "@/lib/server/auth-client";
import { db } from "@/lib/server/db";

export async function POST(req: Request) {
  const { email, password } = (await req.json().catch(() => ({}))) as { email?: string; password?: string };
  if (!email?.trim() || !password) return NextResponse.json({ error: "Enter your email and password." }, { status: 422 });

  const supabase = await authClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  if (error || !data.user) return NextResponse.json({ error: "That email and password don't match." }, { status: 422 });

  // A CRM user's login isn't a contractor login.
  const { data: contractor } = await db().from("contractors").select("active").eq("auth_user_id", data.user.id).maybeSingle();
  if (!contractor?.active) {
    await supabase.auth.signOut();
    return NextResponse.json({ error: "This account isn't set up for the job app. Call the office." }, { status: 422 });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  await (await authClient()).auth.signOut();
  return NextResponse.json({ ok: true });
}

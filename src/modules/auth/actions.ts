"use server";

import { redirect } from "next/navigation";
import { authClient } from "@/lib/server/auth-client";
import { isEmail } from "@/lib/validate";
import { db } from "@/lib/server/db";
import { fail, type ActionResult } from "@/lib/result";
import { getViewer } from "./viewer";

export async function signIn(_prev: unknown, form: FormData): Promise<ActionResult> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!email || !password) return fail("Enter your email and password.");

  const supabase = await authClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return fail("That email and password don't match.");

  // A Supabase login alone isn't enough: they must be an active CRM user.
  if (!(await getViewer())) {
    await supabase.auth.signOut();
    return fail("This account doesn't have access to the CRM.");
  }
  redirect("/leads");
}

export async function signOut() {
  await (await authClient()).auth.signOut();
  redirect("/login");
}

/**
 * First run only: creates the first admin. Refuses once any CRM user exists,
 * so this page can't be used to add accounts later.
 */
export async function createFirstAdmin(_prev: unknown, form: FormData): Promise<ActionResult> {
  const { count } = await db().from("crm_users").select("id", { count: "exact", head: true });
  if (count !== 0) return fail("Setup is already done. Sign in instead.");

  const name = String(form.get("name") ?? "").trim();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!name || !isEmail(email)) return fail("Enter your name and a valid email, like name@example.com.");
  if (password.length < 10) return fail("Use a password of at least 10 characters.");

  const { data, error } = await db().auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) return fail(error?.message ?? "Couldn't create the account.");

  const insert = await db().from("crm_users").insert({ id: data.user.id, name, email, role: "admin" });
  if (insert.error) {
    await db().auth.admin.deleteUser(data.user.id);
    return fail("Couldn't create the account.");
  }

  await (await authClient()).auth.signInWithPassword({ email, password });
  redirect("/leads");
}

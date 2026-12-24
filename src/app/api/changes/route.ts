/**
 * GET /api/changes: a number that goes up whenever anything in the CRM is
 * saved (migration 009). Open CRM pages and the contractor app check it
 * every few seconds and reload only when it moved. Any signed-in person
 * may ask; it says nothing about what changed.
 */
import { NextResponse } from "next/server";
import { authClient } from "@/lib/server/auth-client";
import { db } from "@/lib/server/db";

export async function GET() {
  const { data } = await (await authClient()).auth.getClaims();
  if (!data?.claims.sub) return NextResponse.json({ error: "Sign in again." }, { status: 401 });

  const { data: count, error } = await db().rpc("crm_change_count");
  if (error) console.error("Change count failed", error);
  return NextResponse.json({ n: error ? null : String(count) }, { headers: { "Cache-Control": "no-store" } });
}

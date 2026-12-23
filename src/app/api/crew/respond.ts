import { NextResponse } from "next/server";
import { UserError } from "@/lib/result";
import { getCrewMember, type CrewMember } from "@/modules/crew/auth";

/**
 * Shared by the contractor app's API routes. The app reads the status:
 * 401 = signed out, 422 = won't work if retried (show the message and drop
 * it), anything else = try again later.
 */
export async function crewRoute(handler: (me: CrewMember) => Promise<unknown>): Promise<NextResponse> {
  const me = await getCrewMember();
  if (!me) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  try {
    const data = await handler(me);
    return NextResponse.json(data ?? { ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof UserError) return NextResponse.json({ error: err.message }, { status: 422 });
    console.error("Crew API failed", err);
    return NextResponse.json({ error: "Something went wrong. It will try again." }, { status: 500 });
  }
}

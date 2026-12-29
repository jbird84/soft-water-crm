/**
 * POST /api/intake
 * The website sends each order here when checkout starts. Creates (or reuses,
 * by phone) the contact and adds the lead to Unpaid. Returns { leadId }, which
 * the website puts in the Stripe session metadata as crmLeadId so the Stripe
 * webhook can mark the lead paid. The office is alerted once the reply is sent.
 *
 * Auth: header "Authorization: Bearer <INTAKE_SECRET>" (same value set on the
 * website and here).
 */
import { timingSafeEqual } from "node:crypto";
import { after, NextResponse } from "next/server";
import { env } from "@/lib/server/env";
import { UserError } from "@/lib/result";
import { createLead } from "@/modules/leads/service";
import { alertNewLead } from "@/modules/notify/office";

type IntakeBody = {
  name?: string;
  phone?: string;
  email?: string;
  zip?: string;
  city?: string;
  state?: string;
  birthDate?: string; // YYYY-MM-DD
  title?: string; // e.g. "Water Softener + Reverse Osmosis"
  totalCents?: number; // after any discount
  discountCents?: number;
  payMode?: "deposit" | "full";
  promoCode?: string;
  installDate?: string; // YYYY-MM-DD
};

function authorized(req: Request) {
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${env("INTAKE_SECRET")}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function POST(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body: IntakeBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  try {
    const { leadId } = await createLead({
      contact: {
        name: body.name ?? "",
        phone: body.phone ?? "",
        email: body.email,
        zip: body.zip,
        city: body.city,
        state: body.state,
        birthDate: body.birthDate,
      },
      title: body.title ?? "",
      totalCents: Number(body.totalCents),
      discountCents: Number(body.discountCents ?? 0),
      payMode: body.payMode === "full" ? "full" : "deposit",
      promoCode: body.promoCode,
      installDate: body.installDate,
      source: "website",
    });
    after(() => alertNewLead(leadId));
    return NextResponse.json({ leadId });
  } catch (err) {
    if (err instanceof UserError) return NextResponse.json({ error: err.message }, { status: 400 });
    console.error("Intake failed:", err);
    return NextResponse.json({ error: "Intake failed" }, { status: 500 });
  }
}

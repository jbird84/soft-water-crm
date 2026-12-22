/**
 * Stripe calls this after a payment (its own webhook endpoint, separate from
 * the website's). Verifies the call came from Stripe, then records the
 * payment on the CRM lead named in the session's crmLeadId metadata.
 */
import { NextResponse } from "next/server";
import { env } from "@/lib/server/env";
import { stripe } from "@/lib/server/stripe";
import { handleCheckoutCompleted } from "@/modules/payments/service";

export async function POST(req: Request) {
  const signature = req.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "No signature" }, { status: 400 });

  let event;
  try {
    // Must be the raw body, exactly as Stripe sent it.
    event = stripe().webhooks.constructEvent(await req.text(), signature, env("STRIPE_WEBHOOK_SECRET"));
  } catch (err) {
    console.error("Stripe webhook signature check failed:", err);
    return NextResponse.json({ error: "Bad signature" }, { status: 400 });
  }

  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    try {
      await handleCheckoutCompleted(event.data.object.id);
    } catch (err) {
      // A 500 makes Stripe retry later; recording is safe to repeat.
      console.error("Recording Stripe payment failed:", err);
      return NextResponse.json({ error: "Failed" }, { status: 500 });
    }
  }

  return NextResponse.json({ received: true });
}

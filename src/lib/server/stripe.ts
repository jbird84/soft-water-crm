import "server-only";
import Stripe from "stripe";
import { env } from "./env";

/** Shared Stripe client. Same Stripe account as the website. */
let client: Stripe | undefined;

export function stripe(): Stripe {
  client ??= new Stripe(env("STRIPE_SECRET_KEY"));
  return client;
}

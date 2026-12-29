import "server-only";

/**
 * Every environment variable the CRM reads. Set them in .env.local for local
 * work and in Vercel for the live site. Secrets are never committed.
 */
type EnvName =
  | "NEXT_PUBLIC_SUPABASE_URL"
  | "NEXT_PUBLIC_SUPABASE_ANON_KEY"
  | "SUPABASE_SERVICE_ROLE_KEY"
  | "STRIPE_SECRET_KEY"
  | "STRIPE_WEBHOOK_SECRET"
  | "INTAKE_SECRET";

/** Optional: features that use these turn themselves off when they're missing. */
type OptionalEnvName =
  | "RESEND_API_KEY" // email to contractors and the office
  | "EMAIL_FROM" // e.g. "Soft Water Pros <jobs@send.letsgoh2o.com>"
  | "VAPID_PUBLIC_KEY" // push notifications to the contractor app and the CRM
  | "VAPID_PRIVATE_KEY"
  | "CREW_URL"; // the contractor app's address, e.g. https://crew.letsgoh2o.com

export function env(name: EnvName): string {
  const value = optionalEnv(name);
  if (!value) throw new Error(`Missing env var ${name}`);
  return value;
}

export function optionalEnv(name: EnvName | OptionalEnvName): string | undefined {
  // Trimmed: a stray space pasted into a dashboard shouldn't break anything.
  return process.env[name]?.trim() || undefined;
}

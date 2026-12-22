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

export function env(name: EnvName): string {
  // Trimmed: a stray space pasted into a dashboard shouldn't break anything.
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing env var ${name}`);
  return value;
}

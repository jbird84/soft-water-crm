import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "./env";

/**
 * The one database client for reads and writes. It uses the service role, so
 * it skips row level security: every caller must check the viewer's
 * permissions first (see modules/auth). Never import this into client code.
 */
let client: SupabaseClient | undefined;

export function db(): SupabaseClient {
  client ??= createClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}

/** Throws the Supabase error, if any, and returns the data. */
export function unwrap<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

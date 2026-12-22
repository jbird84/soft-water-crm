import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { env } from "./env";

/**
 * Supabase client used only for sign-in sessions (cookies). Data goes through
 * db() instead. In a Server Component cookies are read-only, so refreshed
 * tokens are written by the proxy (src/proxy.ts) on the next request.
 */
export async function authClient() {
  const store = await cookies();
  return createServerClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("NEXT_PUBLIC_SUPABASE_ANON_KEY"), {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Called from a Server Component: the proxy handles it.
        }
      },
    },
  });
}

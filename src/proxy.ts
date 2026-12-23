import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Keeps the Supabase sign-in cookie fresh and sends signed-out visitors to
 * /login (or the contractor app's /crew/login). This is only a quick first
 * check: pages and actions still verify the user and their role on the
 * server (modules/auth/viewer.ts, modules/crew/auth.ts).
 */
const PUBLIC_PATHS = ["/login", "/setup", "/paid", "/api/", "/crew/login", "/crew/sw.js", "/crew/manifest.webmanifest", "/crew/icon"];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isCrew = pathname === "/crew" || pathname.startsWith("/crew/");

  // crew.letsgoh2o.com is only the contractor app.
  if (request.headers.get("host")?.startsWith("crew.") && !isCrew && !pathname.startsWith("/api/")) {
    return NextResponse.redirect(new URL("/crew", request.url));
  }

  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key) {
    console.error("Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY");
    return new NextResponse("The CRM isn't configured yet.", { status: 503 });
  }

  const supabase = createServerClient(
    url,
    key,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          for (const { name, value } of list) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of list) response.cookies.set(name, value, options);
        },
      },
    },
  );

  // Checks the signed token locally (no trip to Supabase) and refreshes it
  // when it's about to expire.
  const { data } = await supabase.auth.getClaims();
  const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));

  if (!data?.claims && !isPublic) {
    return NextResponse.redirect(new URL(isCrew ? "/crew/login" : "/login", request.url));
  }
  return response;
}

export const config = {
  // Everything except Next's own files and images
  matcher: ["/((?!_next/static|_next/image|favicon.ico|logo.png).*)"],
};

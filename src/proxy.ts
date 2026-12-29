import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Keeps the Supabase sign-in cookie fresh and sends signed-out visitors to
 * /login. This is only a quick first check: pages and actions still verify
 * the user and their role on the server (modules/auth/viewer.ts,
 * modules/crew/auth.ts).
 *
 * The contractor app lives in app/crew but is only served on its own
 * address (crew.letsgoh2o.com), where crew.letsgoh2o.com/login shows
 * app/crew/login. On the CRM's address, /crew sends people there.
 */
const PUBLIC_PATHS = ["/login", "/setup", "/paid", "/api/", "/crew/login", "/crew/sw.js", "/crew/manifest.webmanifest", "/crew/icon", "/crm.webmanifest", "/crm-icon", "/crm-sw.js"];

const isCrewPath = (pathname: string) => pathname === "/crew" || pathname.startsWith("/crew/");
const withoutCrew = (pathname: string) => pathname.slice("/crew".length) || "/";

/** The contractor app's address: CREW_URL, or crew.localhost while building. */
function crewOrigin(request: NextRequest): string {
  const { hostname, port, protocol } = request.nextUrl;
  if (hostname === "localhost") return `${protocol}//crew.localhost${port ? `:${port}` : ""}`;
  return (process.env.CREW_URL?.trim() || "https://crew.letsgoh2o.com").replace(/\/$/, "");
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const onCrewHost = request.headers.get("host")?.startsWith("crew.") ?? false;

  if (!onCrewHost && isCrewPath(pathname)) {
    return NextResponse.redirect(new URL(withoutCrew(pathname) + search, crewOrigin(request)));
  }
  if (onCrewHost && isCrewPath(pathname)) {
    return NextResponse.redirect(new URL(withoutCrew(pathname) + search, request.url));
  }

  // On the crew address every page is the contractor app's.
  const isApi = pathname.startsWith("/api/");
  const internal = onCrewHost && !isApi ? `/crew${pathname === "/" ? "" : pathname}` : pathname;
  const next = () =>
    internal === pathname ? NextResponse.next({ request }) : NextResponse.rewrite(new URL(internal + search, request.url), { request });

  let response = next();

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
          response = next();
          for (const { name, value, options } of list) response.cookies.set(name, value, options);
        },
      },
    },
  );

  // Checks the signed token locally (no trip to Supabase) and refreshes it
  // when it's about to expire.
  const { data } = await supabase.auth.getClaims();
  const isPublic = PUBLIC_PATHS.some((p) => internal.startsWith(p));

  if (!data?.claims && !isPublic) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return response;
}

export const config = {
  // Everything except Next's own files and images
  matcher: ["/((?!_next/static|_next/image|favicon.ico|logo.png).*)"],
};

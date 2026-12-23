import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import { INVITE_COOKIE, inviteCookieOptions } from "@/features/auth/invite-cookie";
import { cookieOptions, fetchWithTimeLimit, supabaseConfig } from "@/lib/supabase/config";

/** Only for signed-out visitors. */
const guestPaths = ["/login", "/register", "/forgot-password"];
/** Open to everyone. Emailed links land on the first three with or without a session. */
const openPaths = ["/verify-email", "/reset-password", "/auth/callback", "/privacy", "/terms"];

/**
 * Refreshes the session and sends visitors to the right side of the login page.
 * Every path not listed above needs a session. This is the first check, not the only one:
 * data access and Server Actions call `requireUser`, and the database enforces Row Level Security.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isGuestPath = guestPaths.includes(pathname);
  const isPublic = isGuestPath || openPaths.includes(pathname);

  if (!supabaseConfig) {
    // The login page shows the setup steps. Nothing else can work yet.
    return pathname === "/login" ? NextResponse.next() : NextResponse.redirect(new URL("/login", request.url));
  }

  // Cleared cookies can linger with an empty value until the browser closes.
  const hadSession = request.cookies.getAll().some(({ name, value }) => value && /-auth-token(\.\d+)?$/.test(name));
  let response = NextResponse.next({ request });
  const supabase = createServerClient(supabaseConfig.url, supabaseConfig.publishableKey, {
    cookieOptions,
    global: { fetch: fetchWithTimeLimit },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([name, value]) => response.headers.set(name, value));
      },
    },
  });

  // Refreshes a token that is about to expire, then verifies its signature.
  const { data } = await supabase.auth.getClaims();

  // A redirect here would break the Server Action protocol. `requireUser` redirects from inside the action.
  if (request.method === "POST" && request.headers.has("next-action")) return response;

  const inviteToken = /^\/invite\/([0-9a-f]{64})$/.exec(pathname)?.[1];
  if (!data && inviteToken) {
    // Logging in or signing up comes first. `login` and the verified page pick it up from here.
    const toLogin = redirectWithCookies("/login?notice=invited", request, response);
    toLogin.cookies.set(INVITE_COOKIE, inviteToken, inviteCookieOptions);
    return toLogin;
  }
  // Called by scripts, which can't do anything with a login page.
  if (!data && pathname.startsWith("/api/")) {
    return Response.json({ message: "Your session has ended. Log in again." }, { status: 401 });
  }
  if (!data && !isPublic) {
    return redirectWithCookies(hadSession ? "/login?notice=session-ended" : "/login", request, response);
  }
  if (inviteToken) response.cookies.delete(INVITE_COOKIE);
  if (data && isGuestPath) {
    return redirectWithCookies("/dashboard", request, response);
  }
  // Vercel labels pages "public", also those that end up with someone's own figures in them. No browser or proxy may keep a copy.
  response.headers.set("cache-control", "private, no-store");
  return response;
}

/** A plain redirect would drop refreshed or cleared session cookies. */
function redirectWithCookies(path: string, request: NextRequest, response: NextResponse) {
  const redirect = NextResponse.redirect(new URL(path, request.url));
  response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  for (const name of ["cache-control", "expires", "pragma"]) {
    const value = response.headers.get(name);
    if (value) redirect.headers.set(name, value);
  }
  return redirect;
}

export const config = {
  matcher: [
    // These files, the service worker and the offline page are the same for everyone, and are fetched without a session.
    "/((?!_next/static|_next/image|favicon.ico|robots\\.txt$|manifest\\.webmanifest$|sw\\.js$|offline$|(?:login|register|forgot-password)$|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
    // Not when they are only loaded ahead: someone who logs in at that moment would get part of the dashboard, a 404.
    { source: "/(login|register|forgot-password)", missing: [{ type: "header", key: "next-router-prefetch" }] },
  ],
};

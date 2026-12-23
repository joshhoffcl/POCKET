import { type NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Where links in verification and recovery emails land.
 * `code` comes from Supabase's default email templates (PKCE) and only works in the browser that asked for it.
 * `token_hash` comes from the custom templates in the README and works in any browser.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  const isRecovery = params.get("type") === "recovery";
  const goTo = (path: string) => NextResponse.redirect(new URL(path, request.url));

  if (code || tokenHash) {
    const supabase = await createClient();
    const { error } = code
      ? await supabase.auth.exchangeCodeForSession(code)
      : await supabase.auth.verifyOtp({ token_hash: tokenHash!, type: isRecovery ? "recovery" : "email" });
    if (!error) return goTo(isRecovery ? "/reset-password" : "/verify-email?status=confirmed");
  }

  // Without a recovery session, that page explains that the link didn't work.
  if (isRecovery) return goTo("/reset-password");
  // Supabase only issues a code after confirming the address, so just the sign-in failed.
  return goTo(`/verify-email?status=${code ? "other-browser" : "expired"}`);
}

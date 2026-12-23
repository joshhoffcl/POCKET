import { cookieOptions } from "@/lib/supabase/config";

/** Holds the token of an invitation link while a signed-out visitor logs in or creates an account. */
export const INVITE_COOKIE = "pocket-invite";

export const inviteCookieOptions = { ...cookieOptions, httpOnly: true, path: "/", maxAge: 24 * 60 * 60 };

/** Where the visitor was heading, or null. The strict pattern keeps the cookie from sending anyone elsewhere. */
export function pendingInvitePath(cookies: { get(name: string): { value: string } | undefined }): string | null {
  const token = cookies.get(INVITE_COOKIE)?.value;
  return token && /^[0-9a-f]{64}$/.test(token) ? `/invite/${token}` : null;
}

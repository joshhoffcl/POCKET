/** How a session began, from the token's `amr` claim. */
type SignInMethod = { method: string; timestamp: number };

const MAX_AGE_SECONDS = 60 * 60;

/**
 * True when the session began with an emailed link in the last hour.
 * Only those sessions may set a new password without the current one, which is also Supabase's rule.
 */
export function beganWithEmailLink(amr: unknown, now = Date.now() / 1000): boolean {
  if (!Array.isArray(amr)) return false;
  return (amr as SignInMethod[]).some(
    ({ method, timestamp }) => (method === "recovery" || method === "otp") && now - timestamp < MAX_AGE_SECONDS,
  );
}

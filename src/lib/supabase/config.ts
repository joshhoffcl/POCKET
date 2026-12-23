const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** Null until both variables are set. The sign-in pages then show setup steps instead of a form. */
export const supabaseConfig = url && publishableKey ? { url, publishableKey } : null;

export function requireSupabaseConfig() {
  if (!supabaseConfig) {
    throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, then restart.");
  }
  return supabaseConfig;
}

/** Session cookies. Development allows cross-site frames so sign-in works inside Mobile Preview. */
export const cookieOptions = {
  secure: true,
  sameSite: process.env.NODE_ENV === "production" ? "lax" : "none",
} as const;

/** For the server. A Supabase that takes a request but never answers would otherwise keep a page loading for minutes. */
export const fetchWithTimeLimit: typeof fetch = (input, init) => {
  const limit = new AbortController();
  // Not AbortSignal.timeout(): its error looks like a lost connection to the library, which then asks three more times.
  setTimeout(() => limit.abort(), 15_000).unref();
  return fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, limit.signal]) : limit.signal });
};

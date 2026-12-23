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

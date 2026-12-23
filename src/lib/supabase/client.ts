import { createBrowserClient } from "@supabase/ssr";
import { cookieOptions, requireSupabaseConfig } from "./config";
import type { Database } from "./database.types";

/** For Client Components. Row Level Security is what protects data read this way. */
export function createClient() {
  const { url, publishableKey } = requireSupabaseConfig();
  return createBrowserClient<Database>(url, publishableKey, { cookieOptions });
}

import "server-only";
import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { cookieOptions, fetchWithTimeLimit, requireSupabaseConfig } from "./config";
import type { Database } from "./database.types";

/** For Server Components, Server Actions and Route Handlers. Make a new one for every request. */
export async function createClient() {
  const cookieStore = await cookies();
  // The client compares token expiry with the clock, which Next.js only allows at request time.
  await io();
  const { url, publishableKey } = requireSupabaseConfig();
  return createServerClient<Database>(url, publishableKey, {
    cookieOptions,
    global: { fetch: fetchWithTimeLimit },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Server Components can't write cookies. `src/proxy.ts` has already refreshed the session.
        }
      },
    },
  });
}

import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

/** Verified claims for this request, or null. Never swap in `getSession()`: it trusts the cookie as is. */
export const getClaims = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return data?.claims ?? null;
});

/** Call this in every Server Action and data function that touches private data. */
export async function requireUser() {
  const claims = await getClaims();
  if (!claims) redirect("/login?notice=session-ended");
  return { id: claims.sub, email: claims.email };
}

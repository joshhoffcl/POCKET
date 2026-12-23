import "server-only";
import { requireUser } from "@/features/auth/session";
import { createClient } from "@/lib/supabase/server";

/** Spaces that would be left without an owner. Archived ones count too, because the others can still open them. */
export async function getSpacesToHandOver() {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shared_space_summaries")
    .select("id, name")
    .eq("my_role", "owner")
    .gt("member_count", 1)
    .order("name")
    .overrideTypes<{ id: string; name: string }[], { merge: false }>();
  if (error) throw new Error(`Could not load the spaces you own (${error.code})`);
  return data;
}

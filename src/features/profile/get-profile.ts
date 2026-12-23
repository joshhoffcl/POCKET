import "server-only";
import { requireUser } from "@/features/auth/session";
import { createClient } from "@/lib/supabase/server";

const PHOTO_URL_SECONDS = 60 * 60;

export async function getProfile() {
  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("full_name, email, avatar_url, created_at")
    .eq("id", user.id)
    .single();
  if (error) throw new Error(`Could not load the profile (${error.code})`);

  // A missing photo falls back to initials, so a storage problem never hides the page.
  const photo = data.avatar_url
    ? await supabase.storage.from("avatars").createSignedUrl(data.avatar_url, PHOTO_URL_SECONDS)
    : null;

  return {
    fullName: data.full_name,
    email: data.email ?? "",
    photoUrl: photo?.data?.signedUrl ?? null,
    joinedAt: data.created_at,
  };
}

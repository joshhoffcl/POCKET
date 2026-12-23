import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { requireUser } from "@/features/auth/session";
import { signedUrls } from "@/lib/supabase/images";
import { containsPattern, listResult, pageRange } from "@/lib/supabase/list";
import { createClient } from "@/lib/supabase/server";
import { recordId } from "@/lib/validation";
import type { SpaceFilters } from "./schemas";
import type {
  InvitationPreview,
  ReceivedInvitation,
  SpaceActivity,
  SpaceInvitation,
  SpacePerson,
  SpaceSummary,
  SpaceWithCover,
} from "./types";

/** Every space the user is in. People have a handful, so there are no pages. */
export async function getSpaces({ status, q, type }: SpaceFilters): Promise<SpaceWithCover[]> {
  await requireUser();
  const supabase = await createClient();
  let query = supabase.from("shared_space_summaries").select("*");
  query = status === "active" ? query.is("archived_at", null) : query.not("archived_at", "is", null);
  if (type) query = query.eq("type", type);
  if (q) query = query.ilike("name", containsPattern(q));
  const { data, error } = await query
    .order("created_at", { ascending: false })
    .overrideTypes<SpaceSummary[], { merge: false }>();
  if (error) throw new Error(`Could not load your spaces (${error.code})`);
  const urls = await signedUrls("space-covers", data.map((space) => space.cover_path));
  return data.map((space) => ({ ...space, coverUrl: urls.get(space.cover_path) ?? null }));
}

/** Null when the space doesn't exist or the user isn't in it. The two look the same on purpose. */
export const getSpace = cache(async (id: string): Promise<SpaceSummary | null> => {
  await requireUser();
  if (!recordId.safeParse(id).success) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shared_space_summaries")
    .select("*")
    .eq("id", id)
    .maybeSingle()
    .overrideTypes<SpaceSummary, { merge: false }>();
  if (error) throw new Error(`Could not load the space (${error.code})`);
  return data;
});

/** For the pages of one space. Shows "not found" to anyone who isn't an active member. */
export async function requireSpace(params: Promise<{ id: string }>): Promise<SpaceSummary> {
  return (await getSpace((await params).id)) ?? notFound();
}

export async function getCoverUrl(space: SpaceSummary): Promise<string | null> {
  return (await signedUrls("space-covers", [space.cover_path])).get(space.cover_path) ?? null;
}

/** Everyone who is or was in any of the user's spaces, longest-standing first. */
export const getAllPeople = cache(async (): Promise<SpacePerson[]> => {
  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shared_space_people")
    .select("*")
    .order("joined_at")
    .order("user_id")
    .overrideTypes<Omit<SpacePerson, "photoUrl" | "isMe">[], { merge: false }>();
  if (error) throw new Error(`Could not load the members (${error.code})`);
  const photos = await signedUrls("avatars", data.map((person) => person.avatar_path));
  return data.map((person) => ({
    ...person,
    full_name: person.full_name || "Unnamed member",
    photoUrl: photos.get(person.avatar_path) ?? null,
    isMe: person.user_id === user.id,
  }));
});

/** People of one space by id, including those who left: their records still carry their name. */
export async function getPeople(spaceId: string): Promise<Map<string, SpacePerson>> {
  const people = await getAllPeople();
  return new Map(people.filter((person) => person.space_id === spaceId).map((person) => [person.user_id, person]));
}

/** Open invitations to a space. Empty for members and viewers, who aren't allowed to see them. */
export async function getInvitations(spaceId: string): Promise<SpaceInvitation[]> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shared_space_invitations")
    .select("id, email, role, invited_by, expires_at")
    .eq("space_id", spaceId)
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .overrideTypes<SpaceInvitation[], { merge: false }>();
  if (error) throw new Error(`Could not load the invitations (${error.code})`);
  return data;
}

/** Open invitations sent to the signed-in user's address. */
export async function getMyInvitations(): Promise<ReceivedInvitation[]> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("my_space_invitations")
    .select("*")
    .order("expires_at")
    .overrideTypes<ReceivedInvitation[], { merge: false }>();
  if (error) throw new Error(`Could not load your invitations (${error.code})`);
  return data;
}

/** Null when no invitation has this token. */
export async function previewInvitation(token: string): Promise<InvitationPreview | null> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("preview_space_invitation", { token })
    .maybeSingle()
    .overrideTypes<InvitationPreview, { merge: false }>();
  if (error) throw new Error(`Could not open the invitation (${error.code})`);
  return data;
}

export async function getActivity(spaceId: string, page: number) {
  await requireUser();
  const supabase = await createClient();
  const response = await supabase
    .from("shared_activity_logs")
    .select("id, actor_id, type, description, amount, changes, created_at", { count: "exact" })
    .eq("space_id", spaceId)
    .order("created_at", { ascending: false })
    .range(...pageRange(page))
    .overrideTypes<SpaceActivity[], { merge: false }>();
  const { rows, total } = listResult(response, "the activity");
  return { activity: rows, total };
}

/** Everything that happened to one transaction or goal, newest first. */
export async function getRecordActivity(spaceId: string, entityId: string): Promise<SpaceActivity[]> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shared_activity_logs")
    .select("id, actor_id, type, description, amount, changes, created_at")
    .eq("space_id", spaceId)
    .eq("entity_id", entityId)
    .order("created_at", { ascending: false })
    .overrideTypes<SpaceActivity[], { merge: false }>();
  if (error) throw new Error(`Could not load the history (${error.code})`);
  return data;
}

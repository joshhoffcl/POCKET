import "server-only";
import { cache } from "react";
import { requireUser } from "@/features/auth/session";
import { createClient } from "@/lib/supabase/server";
import { recordId } from "@/lib/validation";
import { type ChatMessage, type ChatSummary, detailsSchema, type OpenChat } from "./chat";
import { type AiFeature, CONSENT_VERSION } from "./features";

/** The features someone said yes to, in the current wording. */
export const getAllowedAi = cache(async (): Promise<Set<AiFeature>> => {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.from("ai_consents").select("feature").gte("version", CONSENT_VERSION);
  if (error) throw new Error(`Could not load your AI choices (${error.code})`);
  return new Set(data.map(({ feature }) => feature as AiFeature));
});

/** The latest first. Older ones than these are still deleted after 90 days. */
export async function getChats(): Promise<ChatSummary[]> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ai_conversations")
    .select("id, title, space_id, updated_at, shared_spaces(name)")
    .order("updated_at", { ascending: false })
    .order("id")
    .limit(50);
  if (error) throw new Error(`Could not load your chats (${error.code})`);
  return data.map(({ id, title, space_id, updated_at, shared_spaces: space }) => ({
    id,
    title,
    spaceId: space_id,
    spaceName: space?.name ?? null,
    updatedAt: updated_at,
  }));
}

/** Null when it doesn't exist or is someone else's. Without messages when the person has left its space. */
export async function getChat(id: string): Promise<OpenChat | null> {
  await requireUser();
  if (!recordId.safeParse(id).success) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ai_conversations")
    .select("id, space_id, ai_messages(id, role, text, details)")
    .eq("id", id)
    .order("position", { referencedTable: "ai_messages", ascending: false })
    .limit(100, { referencedTable: "ai_messages" })
    .maybeSingle();
  if (error) throw new Error(`Could not load this chat (${error.code})`);
  return (
    data && {
      id: data.id,
      spaceId: data.space_id,
      messages: data.ai_messages.reverse().map(({ id, role, text, details }) => ({
        id,
        role: role as ChatMessage["role"],
        text,
        details: detailsSchema.nullable().catch(null).parse(details),
      })),
    }
  );
}

import type { NextRequest } from "next/server";
import { answerQuestion } from "@/features/ai/assistant";
import { chatTitle, type OpenChat, questionSchema } from "@/features/ai/chat";
import { getChat } from "@/features/ai/data";
import { assistantInstructions } from "@/features/ai/instructions";
import { personalLookups, spaceLookups } from "@/features/ai/lookups";
import { AiError, aiProblems, type Turn } from "@/features/ai/provider";
import { withAi } from "@/features/ai/request";
import { getClaims } from "@/features/auth/session";
import { getSpace } from "@/features/spaces/data";
import { today } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

/** A question and two ids fit easily. */
const MAX_BODY = 4_000;
/** Earlier messages that go along, so "and last month?" makes sense. */
const MAX_HISTORY = 8;

const reply = (status: number, body: object) =>
  Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

/** Answers one question about the signed-in person's own records, or about one of their spaces. */
export async function POST(request: NextRequest) {
  const claims = await getClaims();
  if (!claims) return reply(401, { message: "Your session has ended. Log in again." });
  // Browsers only send this type across sites after asking, and nothing here says yes to that.
  if (!request.headers.get("content-type")?.startsWith("application/json")) return reply(415, { message: "Send JSON." });
  if (Number(request.headers.get("content-length")) > MAX_BODY) return reply(413, { message: "That is too long." });
  const text = await request.text();
  if (text.length > MAX_BODY) return reply(413, { message: "That is too long." });
  const parsed = questionSchema.safeParse(parseJson(text));
  if (!parsed.success) return reply(400, { message: parsed.error.issues[0].message });
  const { chat: chatId, question } = parsed.data;

  try {
    const chat = await getChat(chatId);
    const spaceId = chat ? chat.spaceId : parsed.data.space;
    const space = spaceId ? await getSpace(spaceId) : null;
    if (spaceId && !space) {
      return reply(404, { message: "This space isn’t available. You may not be a member of it any more." });
    }
    const answer = await withAi("assistant", space ? ["shared"] : [], ({ provider, signal, onUse }) =>
      answerQuestion({
        provider,
        signal,
        onUse,
        instructions: assistantInstructions(space ? "space" : "personal", today()),
        history: chat ? historyOf(chat) : [],
        question,
        lookups: space ? spaceLookups(space, claims.sub) : personalLookups,
      }),
    );
    const { text: answerText, ...details } = answer;
    const supabase = await createClient();
    const created = chat
      ? null
      : await supabase.from("ai_conversations").insert({ id: chatId, space_id: spaceId, title: chatTitle(question) });
    const { error } = created?.error
      ? created
      : await supabase.from("ai_messages").insert([
          // Both rows need the same columns.
          { conversation_id: chatId, role: "user", text: question, details: null },
          { conversation_id: chatId, role: "assistant", text: answerText, details },
        ]);
    if (error) console.error("Could not save a chat", { code: error.code });
    return reply(200, { ...answer, saved: !error });
  } catch (error) {
    if (error instanceof AiError) return reply(aiProblems[error.reason][0], { message: aiProblems[error.reason][1] });
    console.error("The assistant failed", { message: error instanceof Error ? error.message : "unknown" });
    return reply(500, { message: "Something went wrong here, and nothing was saved. Try again in a minute." });
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const historyOf = ({ messages }: OpenChat): Turn[] =>
  messages.slice(-MAX_HISTORY).map(({ role, text, details }) => ({
    from: role,
    text: [text, ...(details?.points ?? []).map((point) => `- ${point}`)].join("\n"),
  }));

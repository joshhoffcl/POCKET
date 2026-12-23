"use client";

import { ArrowUp, LoaderCircle, MessagesSquare, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { DialogForm } from "@/components/form/dialog-form";
import { FormMessage } from "@/components/form/form-message";
import { SelectField } from "@/components/form/select-field";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Dialog, useDialog } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { deleteChat } from "../actions";
import { type ChatMessage, type ChatSummary, detailsSchema, MAX_QUESTION, type OpenChat } from "../chat";
import { ChatList } from "./chat-list";
import { ChatMessages } from "./chat-messages";

const personalQuestions = [
  "How much did I spend this month?",
  "Which categories take up most of my spending?",
  "How much have I saved this year?",
  "Which budgets are close to their limits?",
  "Can I reach my savings goals before their deadlines?",
  "Summarize my recent activity.",
];
const spaceQuestions = [
  "How much has our group added to our shared goals?",
  "What did our group spend this month?",
  "Which shared categories cost the most?",
  "Which shared budgets are close to their limits?",
];

const answerSchema = detailsSchema.extend({ text: z.string(), saved: z.boolean() });
const problemSchema = z.object({ message: z.string() });

type Chat = { id: string | null; spaceId: string | null; messages: ChatMessage[] };
const newChat: Chat = { id: null, spaceId: null, messages: [] };

export function Assistant({
  opened,
  chats,
  spaces,
  canAskAboutSpaces,
}: {
  /** The chat in the address. Null starts a new one. */
  opened: OpenChat | null;
  chats: ChatSummary[];
  spaces: { id: string; name: string }[];
  canAskAboutSpaces: boolean;
}) {
  const router = useRouter();
  const [chat, setChat] = useState<Chat>(opened ?? newChat);
  const [question, setQuestion] = useState("");
  const [asked, setAsked] = useState<string | null>(null);
  const [problem, setProblem] = useState<string>();
  const [isListOpen, setIsListOpen] = useState(false);
  const dialog = useDialog("delete");
  const listRef = useRef<HTMLOListElement>(null);
  /** Goes up when another chat opens, so an answer that comes late doesn't land in the wrong one. */
  const [visit, setVisit] = useState(0);
  const latestVisit = useRef(visit);

  function show(next: Chat) {
    setChat(next);
    setVisit((count) => count + 1);
    setQuestion("");
    setAsked(null);
    setProblem(undefined);
  }

  const [lastOpened, setLastOpened] = useState(opened);
  if (opened !== lastOpened) {
    setLastOpened(opened);
    const id = opened?.id ?? null;
    if (id !== chat.id) {
      // Only when the address changed: a refresh while a new chat is on screen must not clear it.
      if (id !== (lastOpened?.id ?? null)) show(opened ?? newChat);
    } else if (opened && opened.messages.length > chat.messages.length) {
      // An answer that arrived while another chat was open, or on another device.
      setChat(opened);
    }
  }
  useEffect(() => {
    latestVisit.current = visit;
  }, [visit]);

  const space = chat.spaceId ? spaces.find(({ id }) => id === chat.spaceId) : null;
  const blocked =
    chat.spaceId === null
      ? null
      : !space
        ? "You’re not a member of this space any more, so what was said about it is hidden. You can still delete this chat."
        : canAskAboutSpaces
          ? null
          : "Questions about Shared Spaces are turned off.";

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>("[data-question]:last-of-type")?.scrollIntoView({ block: "start" });
  }, [chat.id, chat.messages.length, asked]);

  async function ask(text: string) {
    if (asked || blocked || text.trim() === "") return;
    const id = chat.id ?? crypto.randomUUID();
    setAsked(text.trim());
    setQuestion("");
    setProblem(undefined);
    let failure = "POCKET can’t be reached. Check your connection, then try again.";
    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat: id, space: chat.spaceId, question: text.trim() }),
        signal: AbortSignal.timeout(70_000),
      });
      const body: unknown = await response.json();
      const answer = answerSchema.safeParse(body);
      if (response.ok && answer.success) {
        const { text: answerText, saved, ...details } = answer.data;
        if (latestVisit.current === visit) {
          setChat({
            ...chat,
            id: saved ? id : chat.id,
            messages: [
              ...chat.messages,
              { id: crypto.randomUUID(), role: "user", text: text.trim(), details: null },
              { id: crypto.randomUUID(), role: "assistant", text: answerText, details },
            ],
          });
          setAsked(null);
          if (!saved) setProblem("This answer couldn’t be saved, so it won’t be here next time.");
        }
        if (saved && !chat.id && latestVisit.current === visit) router.replace(`/assistant?chat=${id}`, { scroll: false });
        else router.refresh();
        return;
      }
      failure = problemSchema.safeParse(body).data?.message ?? "Something went wrong. Try again in a minute.";
    } catch (error) {
      if (error instanceof DOMException && error.name === "TimeoutError") failure = "That took too long. Try again.";
    }
    if (latestVisit.current !== visit) return;
    setAsked(null);
    setQuestion(text);
    setProblem(failure);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void ask(question);
  }
  function submitOnEnter(event: KeyboardEvent) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    void ask(question);
  }

  const isEmpty = chat.messages.length === 0 && !asked;
  const about = space ? space.name : chat.spaceId ? "a space you left" : "your own records";
  const startNew = () => {
    show(newChat);
    router.push("/assistant", { scroll: false });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Assistant"
        description="Ask about what you recorded in POCKET."
        action={
          <div className="flex gap-2">
            <Sheet open={isListOpen} onOpenChange={setIsListOpen}>
              <SheetTrigger render={<Button variant="outline" className="h-11 px-4 lg:hidden" />}>
                <MessagesSquare aria-hidden="true" />
                Chats
              </SheetTrigger>
              <SheetContent side="bottom" className="max-h-[80dvh] rounded-t-2xl pb-[env(safe-area-inset-bottom)]">
                <SheetHeader>
                  <SheetTitle>Chats</SheetTitle>
                </SheetHeader>
                <div className="overflow-y-auto px-2 pb-4">
                  <ChatList chats={chats} openId={chat.id} onOpen={() => setIsListOpen(false)} />
                </div>
              </SheetContent>
            </Sheet>
            {!isEmpty && (
              <Button variant="outline" className="h-11 px-4" onClick={startNew}>
                <Plus aria-hidden="true" />
                New chat
              </Button>
            )}
          </div>
        }
      />

      <div className="grid gap-x-8 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <section aria-label="Chat" className="flex min-h-[60dvh] min-w-0 flex-col">
          {!isEmpty && (
            <div className="mb-4 flex items-center justify-between gap-4">
              <p className="min-w-0 truncate text-sm text-muted-foreground">
                About <span className="font-medium text-foreground">{about}</span>
              </p>
              {chat.id && (
                <Button variant="ghost" className="h-11 text-muted-foreground" onClick={() => dialog.show("delete")}>
                  <Trash2 aria-hidden="true" />
                  Delete chat
                </Button>
              )}
            </div>
          )}

          {isEmpty && chat.id === null && (
            <div className="space-y-5">
              {spaces.length > 0 && canAskAboutSpaces && (
                <div className="max-w-sm">
                  <SelectField
                    name="about"
                    label="About"
                    value={chat.spaceId ?? ""}
                    onChange={(event) => setChat({ ...newChat, spaceId: event.target.value || null })}
                    options={[
                      { value: "", label: "My own records" },
                      ...spaces.map(({ id, name }) => ({ value: id, label: name })),
                    ]}
                  />
                </div>
              )}
              <div>
                <h2 className="text-base font-semibold">What would you like to know?</h2>
                <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                  {(space ? spaceQuestions : personalQuestions).map((suggestion) => (
                    <li key={suggestion}>
                      <button
                        type="button"
                        onClick={() => void ask(suggestion)}
                        className="min-h-12 w-full cursor-pointer rounded-lg bg-card px-4 py-2.5 text-left text-sm transition-colors hover:bg-accent"
                      >
                        {suggestion}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
              {spaces.length > 0 && !canAskAboutSpaces && (
                <p className="text-sm text-muted-foreground">
                  To ask about a Shared Space too, turn that on in{" "}
                  <Link href="/settings#ai" className="font-medium text-primary underline underline-offset-4">
                    Settings
                  </Link>
                  .
                </p>
              )}
            </div>
          )}

          <ol ref={listRef} className="space-y-6">
            <ChatMessages messages={chat.messages} />
            {asked && (
              <ChatMessages messages={[{ id: "asked", role: "user", text: asked, details: null }]} />
            )}
          </ol>
          <div role="status" className="mt-6 empty:hidden">
            {asked && (
              <p className="flex items-center gap-2.5 text-sm text-muted-foreground">
                <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                Looking at {space ? "the group’s figures" : "your figures"}…
              </p>
            )}
          </div>
          {/* Read out on its own, without the rest of the chat. */}
          <p aria-live="polite" className="sr-only">
            {!asked && chat.messages.length > 0 && "The answer is ready."}
          </p>

          <div className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-10 mt-auto bg-background pt-4 pb-3 md:bottom-0">
            <div className="mb-3 empty:hidden">
              <FormMessage status="error">{blocked ?? problem}</FormMessage>
            </div>
            {!blocked && (
              <form
                onSubmit={submit}
                className="flex items-end gap-2 rounded-2xl border border-input bg-card p-1.5 has-focus-visible:border-ring has-[textarea:focus-visible]:ring-3 has-[textarea:focus-visible]:ring-ring/50"
              >
                <label htmlFor="question" className="sr-only">
                  Your question
                </label>
                <textarea
                  id="question"
                  rows={1}
                  maxLength={MAX_QUESTION}
                  value={question}
                  onChange={(event) => setQuestion(event.target.value)}
                  onKeyDown={submitOnEnter}
                  placeholder={space ? `Ask about ${space.name}` : "Ask about your money"}
                  enterKeyHint="send"
                  className="field-sizing-content max-h-40 min-h-11 min-w-0 flex-1 resize-none bg-transparent px-3 py-2.5 text-base outline-none placeholder:truncate md:text-sm md:leading-6"
                />
                <Button type="submit" disabled={asked !== null || question.trim() === ""} className="h-11 rounded-xl px-4">
                  <ArrowUp aria-hidden="true" />
                  Ask
                </Button>
              </form>
            )}
            <p className="mt-2 px-1 text-xs text-muted-foreground">
              AI-generated answers can be incomplete or wrong. Check them against your records before you decide anything.
            </p>
          </div>
        </section>

        <aside aria-label="Chats" className="hidden lg:block">
          <h2 className="mb-3 px-3 text-base font-semibold">Chats</h2>
          <ChatList chats={chats} openId={chat.id} />
        </aside>
      </div>

      <Dialog
        open={dialog.open}
        onOpenChange={dialog.setOpen}
        title="Delete this chat?"
        description="Its questions and answers are gone for good. Your financial records stay as they are."
        isConfirmation
      >
        <DialogForm
          key={dialog.key}
          action={deleteChat}
          submitLabel="Delete chat"
          pendingLabel="Deleting…"
          onClose={dialog.close}
          onSaved={startNew}
        >
          <input type="hidden" name="id" value={chat.id ?? ""} />
        </DialogForm>
      </Dialog>
    </div>
  );
}

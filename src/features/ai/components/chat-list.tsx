import { MessagesSquare } from "lucide-react";
import Link from "next/link";
import { formatDate } from "@/lib/dates";
import type { ChatSummary } from "../chat";

export function ChatList({ chats, openId, onOpen }: { chats: ChatSummary[]; openId: string | null; onOpen?: () => void }) {
  return (
    <>
      {chats.length > 0 ? (
        <ul className="space-y-0.5">
          {chats.map(({ id, title, spaceName, updatedAt }) => (
            <li key={id}>
              <Link
                href={`/assistant?chat=${id}`}
                onClick={onOpen}
                aria-current={id === openId ? "true" : undefined}
                className="block min-h-11 rounded-lg px-3 py-2 transition-colors hover:bg-muted aria-[current=true]:bg-accent"
              >
                <span className="block truncate text-sm font-medium">{title}</span>
                <span className="block truncate text-[0.8125rem] text-muted-foreground">
                  {spaceName ?? "Your records"} · {formatDate(updatedAt)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="flex items-center gap-2 px-3 text-sm text-muted-foreground">
          <MessagesSquare aria-hidden="true" className="size-4 shrink-0" />
          Your chats show up here.
        </p>
      )}
      <p className="mt-4 px-3 text-[0.8125rem] text-muted-foreground">A chat is deleted 90 days after its last message.</p>
    </>
  );
}

import Link from "next/link";
import { Fragment } from "react";
import type { ChatMessage } from "../chat";

/** Plain text only: whatever a model writes, it can't become a link, an image or markup here. */
export function ChatMessages({ messages }: { messages: ChatMessage[] }) {
  return messages.map(({ id, role, text, details }) =>
    role === "user" ? (
      <li key={id} data-question className="flex scroll-mt-4 justify-end">
        <p className="max-w-[85%] rounded-2xl bg-accent px-4 py-2.5 text-sm whitespace-pre-wrap wrap-anywhere text-accent-foreground">
          <span className="sr-only">You asked: </span>
          {text}
        </p>
      </li>
    ) : (
      <li key={id} className="max-w-[70ch] space-y-3 text-sm leading-relaxed wrap-anywhere">
        <p>
          <span className="sr-only">The assistant answered: </span>
          {text}
        </p>
        {details && details.points.length > 0 && (
          <ul className="list-disc space-y-1 pl-5 marker:text-ring">
            {details.points.map((point, index) => (
              <li key={index}>{point}</li>
            ))}
          </ul>
        )}
        {details?.nextStep && <p>{details.nextStep}</p>}
        {details && details.sources.length > 0 && (
          <p className="text-[0.8125rem] text-muted-foreground">
            Figures from{" "}
            {details.sources.map(({ title, period, href }, index) => (
              <Fragment key={index}>
                {index > 0 && "; "}
                <Link href={href} className="underline underline-offset-4 hover:text-foreground">
                  {title}, {period}
                </Link>
              </Fragment>
            ))}
          </p>
        )}
      </li>
    ),
  );
}

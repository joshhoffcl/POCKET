"use client";

import { LoaderCircle, MessageCircleQuestion, Undo2, X } from "lucide-react";
import { useState, useTransition } from "react";
import { FormMessage } from "@/components/form/form-message";
import { Button } from "@/components/ui/button";
import type { Answer } from "@/features/ai/assistant";
import { announce } from "@/lib/connection";
import { dismissSuggestion, explainSuggestion, restoreSuggestion } from "../actions";

export function DismissButton({ suggestion, isDismissed }: { suggestion: { key: string; title: string }; isDismissed: boolean }) {
  const [isPending, startTransition] = useTransition();
  const Icon = isDismissed ? Undo2 : X;
  return (
    <Button
      variant="ghost"
      className="-my-2 -mr-2 h-11 shrink-0 px-3 text-muted-foreground"
      disabled={isPending}
      onClick={() =>
        startTransition(() => announce((isDismissed ? restoreSuggestion : dismissSuggestion)(suggestion.key)))
      }
    >
      {isPending ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <Icon aria-hidden="true" />}
      {isDismissed ? "Bring back" : "Dismiss"}
      <span className="sr-only">: {suggestion.title}</span>
    </Button>
  );
}

/** The suggestion in other words. Shown once, never stored. */
export function ExplainButton({ suggestion }: { suggestion: { key: string; title: string } }) {
  const [isPending, startTransition] = useTransition();
  const [result, setResult] = useState<{ answer: Answer } | { problem: string } | null>(null);
  return (
    <>
      {!(result && "answer" in result) && (
        <Button
          variant="outline"
          className="h-11 px-4"
          disabled={isPending}
          onClick={() =>
            startTransition(async () =>
              setResult(
                await explainSuggestion(suggestion.key).catch(() => ({
                  problem: "POCKET can’t be reached. Check your connection, then try again.",
                })),
              ),
            )
          }
        >
          {isPending ? (
            <LoaderCircle aria-hidden="true" className="animate-spin" />
          ) : (
            <MessageCircleQuestion aria-hidden="true" />
          )}
          {isPending ? "Explaining…" : "Explain with AI"}
          <span className="sr-only">: {suggestion.title}</span>
        </Button>
      )}
      <div aria-live="polite" className="basis-full empty:hidden">
        {result && "answer" in result && (
          <div className="max-w-[70ch] space-y-2 border-t pt-4 text-sm leading-relaxed wrap-anywhere">
            <p>{result.answer.text}</p>
            {result.answer.points.length > 0 && (
              <ul className="list-disc space-y-1 pl-5 marker:text-ring">
                {result.answer.points.map((point, index) => (
                  <li key={index}>{point}</li>
                ))}
              </ul>
            )}
            {result.answer.nextStep && <p>{result.answer.nextStep}</p>}
            <p className="text-[0.8125rem] text-muted-foreground">
              Written by AI, so it can be incomplete or wrong. Go by the figures above.
            </p>
          </div>
        )}
      </div>
      {result && "problem" in result && (
        <div className="basis-full">
          <FormMessage status="error">{result.problem}</FormMessage>
        </div>
      )}
    </>
  );
}

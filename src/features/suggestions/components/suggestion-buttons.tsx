"use client";

import { LoaderCircle, Undo2, X } from "lucide-react";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { announce } from "@/lib/connection";
import { dismissSuggestion, restoreSuggestion } from "../actions";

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

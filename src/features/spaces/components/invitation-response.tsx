"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form/form-message";
import { Button } from "@/components/ui/button";
import { respondToInvitation } from "../member-actions";

export function InvitationResponse({ id, name }: { id: string; name: string }) {
  const [state, answer, isPending] = useActionState(respondToInvitation, {});
  return (
    <form action={answer} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <div className="flex gap-2">
        <Button type="submit" name="answer" value="accept" disabled={isPending} className="h-11 px-5">
          Accept<span className="sr-only"> the invitation to {name}</span>
        </Button>
        <Button type="submit" name="answer" value="decline" variant="outline" disabled={isPending} className="h-11 px-5">
          Decline<span className="sr-only"> the invitation to {name}</span>
        </Button>
      </div>
      <FormMessage status={state.status}>{state.message}</FormMessage>
    </form>
  );
}

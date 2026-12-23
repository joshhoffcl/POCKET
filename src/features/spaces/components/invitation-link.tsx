"use client";

import { Check, Copy, Mail } from "lucide-react";
import { useRef, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** The one time a link can be shown: only its hash is stored. */
export function InvitationLink({ email, link, onClose }: { email: string; link: string; onClose: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isCopied, setIsCopied] = useState(false);

  async function copy() {
    inputRef.current?.select();
    try {
      await navigator.clipboard.writeText(link);
      setIsCopied(true);
    } catch {
      // Clipboard access is blocked. The link is selected, so the person can copy it themselves.
    }
  }

  const subject = encodeURIComponent("Join my Shared Space on POCKET");
  const body = encodeURIComponent(`Open this link to join. It works once, for this address only:\n\n${link}`);
  return (
    <div className="space-y-5">
      <p className="text-sm wrap-anywhere">
        POCKET doesn’t send emails, so share this link with <strong className="font-medium">{email}</strong> yourself. It
        works once, for that address only, and expires in 7 days.
      </p>
      <div className="flex gap-2">
        <Input
          ref={inputRef}
          readOnly
          value={link}
          aria-label="Invitation link"
          onFocus={(event) => event.target.select()}
          className="h-11 min-w-0 flex-1 bg-card px-3 dark:bg-card"
        />
        <Button className="h-11 px-4" onClick={() => void copy()}>
          {isCopied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          <span aria-live="polite">{isCopied ? "Copied" : "Copy"}</span>
        </Button>
      </div>
      <p className="text-[0.8125rem] text-muted-foreground">
        You won’t see this link again. If it gets lost, make a new one from the pending invitations.
      </p>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="outline" className="h-11 px-5" onClick={onClose}>
          Done
        </Button>
        <a
          href={`mailto:${encodeURIComponent(email)}?subject=${subject}&body=${body}`}
          className={cn(buttonVariants({ variant: "outline" }), "h-11 px-5")}
        >
          <Mail aria-hidden="true" />
          Write an email
        </a>
      </div>
    </div>
  );
}

"use client";

import { ChevronDown, CloudOff, RefreshCw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { Category } from "@/features/transactions/types";
import { rememberAccount } from "../drafts";
import { sendDrafts } from "../send";
import { useDrafts, useIsOnline } from "../use-device";
import { DraftList } from "./draft-list";

const count = (number: number) => (number === 1 ? "1 transaction" : `${number} transactions`);

/** Says when the device is offline and what is only on it, and sends that once there is a connection. */
export function OfflineStatus({ owner, categories }: { owner: string; categories: Category[] | null }) {
  const isOnline = useIsOnline();
  const drafts = useDrafts(owner);
  const [attempt, setAttempt] = useState(0);
  const [isCutOff, setIsCutOff] = useState(false);
  const account = useMemo(() => ({ owner, categories: categories ?? [] }), [owner, categories]);
  const waiting = drafts.filter(({ problem }) => problem === null).length;

  useEffect(() => {
    // Without categories the list from last time is still the best one.
    if (account.categories.length > 0) rememberAccount(account);
  }, [account]);

  useEffect(() => {
    if (!isOnline || waiting === 0) return;
    let isStale = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void sendDrafts(owner).then((sent) => {
      if (sent.saved > 0) toast.success(`${count(sent.saved)} saved to POCKET.`);
      if (isStale) return;
      setIsCutOff(sent.isCutOff);
      if (sent.isCutOff) timer = setTimeout(() => setAttempt((number) => number + 1), 30_000);
    });
    return () => {
      isStale = true;
      clearTimeout(timer);
    };
  }, [isOnline, waiting, owner, attempt]);

  const text = !isOnline
    ? drafts.length > 0
      ? `You’re offline. ${count(drafts.length)} on this device ${drafts.length === 1 ? "isn’t" : "aren’t"} saved to POCKET yet.`
      : "You’re offline, so what you see may be out of date. New transactions stay on this device until you’re back."
    : waiting > 0
      ? isCutOff
        ? `POCKET can’t be reached. ${count(waiting)} on this device ${waiting === 1 ? "isn’t" : "aren’t"} saved yet.`
        : `Saving ${count(waiting)} from this device…`
      : drafts.length > 0
        ? `${count(drafts.length)} on this device ${drafts.length === 1 ? "wasn’t" : "weren’t"} saved. Check why.`
        : null;

  return (
    <div role="status" className="mb-5 empty:hidden">
      {text && (
        <details className="group rounded-2xl bg-card px-5 py-4 text-sm sm:px-6">
          <summary className="flex cursor-pointer list-none items-start gap-3 [&::-webkit-details-marker]:hidden">
            {isOnline ? (
              <RefreshCw aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            ) : (
              <CloudOff aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            )}
            <span className="min-w-0 flex-1 font-medium">{text}</span>
            <ChevronDown
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none"
            />
          </summary>
          <div className="mt-4 border-t pt-4">
            {drafts.length > 0 ? (
              <DraftList drafts={drafts} account={account} />
            ) : (
              <p className="max-w-[65ch] text-muted-foreground">
                Add a transaction as usual. It’s sent when the connection returns, and counts from then on. Everything else
                needs a connection.
              </p>
            )}
            {isOnline && isCutOff && (
              <Button variant="outline" className="mt-4 h-11 px-4" onClick={() => setAttempt((number) => number + 1)}>
                Try again now
              </Button>
            )}
          </div>
        </details>
      )}
    </div>
  );
}

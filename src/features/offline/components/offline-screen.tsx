"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect } from "react";
import { DashboardSection } from "@/components/dashboard-section";
import { Button } from "@/components/ui/button";
import { Dialog, useDialog } from "@/components/ui/dialog";
import { TransactionForm } from "@/features/transactions/components/transaction-form";
import { type Account, keepDraft } from "../drafts";
import { useAccount, useDrafts } from "../use-device";
import { DraftList } from "./draft-list";

/** Shown by the service worker in place of any page that can't be loaded. */
export function OfflineScreen() {
  const account = useAccount();
  const router = useRouter();
  /** The address is still the one that was asked for, unless someone opened this page itself. */
  const openAgain = useCallback(
    () => (location.pathname === "/offline" ? router.push("/dashboard") : location.reload()),
    [router],
  );
  return (
    <>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">
        Your records need a connection, because POCKET doesn’t keep them on this device.
      </p>
      <Button size="lg" className="mt-6 px-4" onClick={openAgain}>
        Try again
      </Button>
      {account && <WriteDown account={account} openAgain={openAgain} />}
    </>
  );
}

function WriteDown({ account, openAgain }: { account: Account; openAgain: () => void }) {
  const dialog = useDialog("new");
  const drafts = useDrafts(account.owner);
  const isTyping = dialog.open;
  useEffect(() => {
    // Not while something is being typed.
    if (isTyping) return;
    // Only once POCKET answers: devices call themselves online too early, and POCKET itself can be down.
    const look = () =>
      fetch("/manifest.webmanifest", { cache: "no-store" }).then(
        ({ ok }) => ok && openAgain(),
        () => {},
      );
    const timer = setInterval(look, 5000);
    window.addEventListener("online", look);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", look);
    };
  }, [isTyping, openAgain]);
  return (
    <div className="mt-10 w-full max-w-lg text-left">
      <DashboardSection
        title="Not saved yet"
        action={
          <Button variant="outline" className="h-11 px-4" onClick={() => dialog.show("new")}>
            <Plus aria-hidden="true" />
            Add transaction
          </Button>
        }
      >
        {drafts.length > 0 ? (
          <DraftList drafts={drafts} account={account} />
        ) : (
          <p className="text-sm text-muted-foreground">
            Write down what you spend or receive. It stays on this device and is saved to POCKET once you’re back.
          </p>
        )}
      </DashboardSection>
      <Dialog open={dialog.open} onOpenChange={dialog.setOpen} title="Add transaction">
        <TransactionForm
          key={dialog.key}
          action={async (_, formData) => keepDraft(formData)}
          submitLabel="Keep on this device"
          categories={account.categories}
          pockets={[]}
          onClose={dialog.close}
        />
      </Dialog>
    </div>
  );
}

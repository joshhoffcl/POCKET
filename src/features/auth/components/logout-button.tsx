"use client";

import { LogOut } from "lucide-react";
import { useState } from "react";
import { useFormStatus } from "react-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { forgetAccount } from "@/features/offline/drafts";
import { useAccount, useDrafts } from "@/features/offline/use-device";
import { connectionLost } from "@/lib/connection";

/** Inside a form that logs out. Nothing of this account stays on the device afterwards. */
export function LogoutButton() {
  const { pending } = useFormStatus();
  const [form, setForm] = useState<HTMLFormElement | null>(null);
  const drafts = useDrafts(useAccount()?.owner ?? "").length;
  return (
    <>
      <Button
        type="submit"
        variant="outline"
        disabled={pending}
        className="h-11 w-full px-5 sm:w-auto"
        onClick={(event) => {
          if (!navigator.onLine) {
            event.preventDefault();
            toast.error(connectionLost);
          } else if (drafts > 0) {
            event.preventDefault();
            setForm(event.currentTarget.form);
          } else {
            forgetAccount();
          }
        }}
      >
        <LogOut aria-hidden="true" />
        {pending ? "Logging out…" : "Log out"}
      </Button>
      <Dialog
        open={form !== null}
        onOpenChange={() => setForm(null)}
        title="Log out and remove what isn’t saved?"
        description={`${drafts === 1 ? "1 transaction is" : `${drafts} transactions are`} only on this device. Logging out removes ${drafts === 1 ? "it" : "them"} for good, so the next person here can’t see ${drafts === 1 ? "it" : "them"}.`}
        isConfirmation
      >
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" className="h-11 px-5" onClick={() => setForm(null)}>
            Cancel
          </Button>
          <Button
            className="h-11 px-5"
            onClick={() => {
              forgetAccount();
              setForm(null);
              form?.requestSubmit();
            }}
          >
            Remove and log out
          </Button>
        </div>
      </Dialog>
    </>
  );
}

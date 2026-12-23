"use client";

import Link from "next/link";
import { ActionForm } from "@/components/form/action-form";
import { PasswordField } from "@/components/form/password-field";
import { Button } from "@/components/ui/button";
import { Dialog, useDialog } from "@/components/ui/dialog";
import { textLink } from "@/features/auth/components/text-link";
import { forgetAccount } from "@/features/offline/drafts";
import { deleteAccount } from "../actions";

export function DeleteAccount({ spacesToHandOver }: { spacesToHandOver: { id: string; name: string }[] }) {
  const dialog = useDialog("delete");
  if (spacesToHandOver.length > 0) {
    return (
      <div className="space-y-2 text-sm">
        <p className="text-muted-foreground">
          You own spaces that other people still use. Make someone else the owner of each one, then you can delete your
          account.
        </p>
        <ul className="space-y-1">
          {spacesToHandOver.map(({ id, name }) => (
            <li key={id}>
              <Link href={`/spaces/${id}/members`} className={textLink}>
                {name}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    );
  }
  return (
    <>
      <p className="text-sm text-muted-foreground">
        This deletes your transactions, goals, budgets, pockets, receipts, photos and chats, and every space that only you
        are in. Other members of a Shared Space keep its records, with “Former member” in place of your name. Notes and
        titles you wrote there stay as they are.
      </p>
      <Button variant="outline" className="mt-4 h-11 w-full px-5 sm:w-auto" onClick={() => dialog.show("delete")}>
        Delete my account
      </Button>
      <Dialog
        open={dialog.open}
        onOpenChange={dialog.setOpen}
        title="Delete your account for good?"
        description="Nobody can bring it back, not even us. Download your data first if you might need it."
        isConfirmation
      >
        <ActionForm
          key={dialog.key}
          action={deleteAccount}
          submitLabel="Delete for good"
          pendingLabel="Deleting…"
          onCancel={dialog.close}
          onSuccess={() => {
            forgetAccount();
            // A full load, so nothing of the account stays in memory either.
            window.location.replace("/login?notice=account-deleted");
          }}
        >
          <PasswordField name="password" label="Your password" autoComplete="current-password" />
        </ActionForm>
      </Dialog>
    </>
  );
}

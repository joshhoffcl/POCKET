"use client";

import { useState } from "react";
import { DialogForm } from "@/components/form/dialog-form";
import { MoneyField } from "@/components/form/money-field";
import { TextField } from "@/components/form/text-field";
import { Button } from "@/components/ui/button";
import { Dialog, useDialog } from "@/components/ui/dialog";
import type { SpaceSummary } from "@/features/spaces/types";
import { today } from "@/lib/dates";
import { formatMoney, toPesoInput } from "@/lib/money";
import { recordSettlement } from "../shared-actions";
import type { SharedTransaction, SplitBalance } from "../types";

type Props = {
  transaction: Pick<SharedTransaction, "id" | "title">;
  part: SplitBalance;
  space: Pick<SpaceSummary, "id" | "currency">;
  /** Who owes the share. Null when it's the person looking. */
  name: string | null;
  payer: string;
};

export function SettleButton(props: Props) {
  const { transaction, name, payer } = props;
  const dialog = useDialog("settle");
  return (
    <>
      <Button variant="outline" className="h-11 px-4" onClick={() => dialog.show("settle")}>
        Settle<span className="sr-only"> {name ? `${name}’s share` : "your share"}</span>
      </Button>
      <Dialog
        open={dialog.open}
        onOpenChange={dialog.setOpen}
        title={name ? `Settle ${name}’s share` : "Settle your share"}
        description={`Records that ${name ?? "you"} paid ${payer} back for “${transaction.title}”. POCKET keeps the note and moves no money.`}
      >
        <SettleForm key={dialog.key} {...props} onClose={dialog.close} />
      </Dialog>
    </>
  );
}

function SettleForm({ transaction, part, space, onClose }: Props & { onClose: () => void }) {
  const [id] = useState(() => crypto.randomUUID());
  return (
    <DialogForm action={recordSettlement} submitLabel="Record settlement" pendingLabel="Saving…" onClose={onClose}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="spaceId" value={space.id} />
      <input type="hidden" name="transactionId" value={transaction.id} />
      <input type="hidden" name="fromMember" value={part.member_id ?? ""} />
      <MoneyField
        name="amount"
        label="Amount"
        currency={space.currency}
        defaultValue={toPesoInput(part.outstanding)}
        hint={`${formatMoney(part.outstanding, space.currency)} still owed. Enter less for a partial payment.`}
      />
      <TextField type="date" name="date" label="Date" max={today()} defaultValue={today()} />
      <TextField name="note" label="Note" optional maxLength={300} autoComplete="off" />
    </DialogForm>
  );
}

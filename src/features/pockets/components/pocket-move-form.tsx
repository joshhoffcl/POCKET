"use client";

import { useState } from "react";
import { DialogForm } from "@/components/form/dialog-form";
import { MoneyField } from "@/components/form/money-field";
import { SelectField } from "@/components/form/select-field";
import { TextField } from "@/components/form/text-field";
import { today } from "@/lib/dates";
import { formatPeso } from "@/lib/money";
import { movePocketMoney } from "../actions";
import type { PocketOption, PocketSummary } from "../types";

export type MoveKind = "add" | "take-out" | "transfer";

const submitLabels = { add: "Add money", "take-out": "Take money out", transfer: "Transfer" };

export function PocketMoveForm({
  pocket,
  kind,
  otherPockets,
  unassigned,
  onClose,
}: {
  pocket: PocketSummary;
  kind: MoveKind;
  /** Active pockets a transfer can go to. */
  otherPockets: PocketOption[];
  /** Integer centavos that are in no goal or pocket. */
  unassigned: number;
  onClose: () => void;
}) {
  const [id] = useState(() => crypto.randomUUID());
  return (
    <DialogForm action={movePocketMoney} submitLabel={submitLabels[kind]} pendingLabel="Saving…" onClose={onClose}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="pocketId" value={pocket.id} />
      {kind === "transfer" && (
        <SelectField
          name="otherPocketId"
          label="To"
          defaultValue=""
          options={[
            { value: "", label: "Choose a pocket" },
            ...otherPockets.map(({ id: value, name, balance }) => ({ value, label: `${name} (${formatPeso(balance)})` })),
          ]}
        />
      )}
      <MoneyField
        name="amount"
        label="Amount"
        hint={
          kind === "add"
            ? `${formatPeso(Math.max(unassigned, 0))} isn’t in a goal or pocket yet`
            : `${formatPeso(Math.max(pocket.balance, 0))} available`
        }
      />
      <TextField type="date" name="date" label="Date" max={today()} defaultValue={today()} />
      <TextField name="note" label="Note" optional maxLength={300} autoComplete="off" />
    </DialogForm>
  );
}

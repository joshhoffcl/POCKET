"use client";

import { useState } from "react";
import { ChoiceField } from "@/components/form/choice-field";
import { DialogForm } from "@/components/form/dialog-form";
import { MoneyField } from "@/components/form/money-field";
import { TextField } from "@/components/form/text-field";
import { today } from "@/lib/dates";
import type { SpaceSummary } from "@/features/spaces/types";
import { formatMoney, toPesoInput } from "@/lib/money";
import { addGoalEntry, correctGoalEntry } from "../actions";
import { addSharedGoalEntry, correctSharedGoalEntry } from "../shared-actions";
import type { GoalEntry, GoalSummary } from "../types";

/**
 * Records a deposit or withdrawal, or corrects the entry passed in. Rendered only in an open dialog.
 * With `space`, the goal belongs to that Shared Space.
 */
export function GoalEntryForm({
  space,
  onClose,
  ...props
}: { space?: Pick<SpaceSummary, "id" | "currency">; onClose: () => void } & ({ goal: GoalSummary; type: GoalEntry["type"] } | { entry: GoalEntry })) {
  const [id] = useState(() => crypto.randomUUID());
  const entry = "entry" in props ? props.entry : undefined;
  const type = "entry" in props ? props.entry.type : props.type;
  const currency = space?.currency ?? "PHP";
  const [add, correct] = space ? [addSharedGoalEntry, correctSharedGoalEntry] : [addGoalEntry, correctGoalEntry];
  return (
    <DialogForm
      action={entry ? correct : add}
      submitLabel={entry ? "Save correction" : type === "deposit" ? "Record deposit" : "Record withdrawal"}
      pendingLabel="Saving…"
      onClose={onClose}
    >
      <input type="hidden" name="id" value={id} />
      {space && <input type="hidden" name="spaceId" value={space.id} />}
      {"entry" in props ? (
        <>
          <input type="hidden" name="entryId" value={props.entry.id} />
          <ChoiceField
            name="type"
            label="Type"
            defaultValue={type}
            choices={[
              { value: "deposit", label: "Deposit" },
              { value: "withdrawal", label: "Withdrawal" },
            ]}
          />
        </>
      ) : (
        <>
          <input type="hidden" name="goalId" value={props.goal.id} />
          <input type="hidden" name="type" value={type} />
        </>
      )}
      <MoneyField
        name="amount"
        label="Amount"
        currency={currency}
        defaultValue={entry && toPesoInput(entry.amount)}
        hint={
          "goal" in props
            ? type === "withdrawal"
              ? `${formatMoney(props.goal.balance, currency)} available`
              : `${formatMoney(props.goal.remaining, currency)} left to reach the target`
            : undefined
        }
      />
      <TextField type="date" name="date" label="Date" max={today()} defaultValue={entry?.entry_date ?? today()} />
      <TextField name="note" label="Note" optional maxLength={300} autoComplete="off" defaultValue={entry?.note} />
    </DialogForm>
  );
}

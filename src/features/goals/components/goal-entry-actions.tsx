"use client";

import { Pencil, Undo2 } from "lucide-react";
import { useState } from "react";
import { ActionMenu } from "@/components/action-menu";
import { DialogForm } from "@/components/form/dialog-form";
import { Dialog, useDialog } from "@/components/ui/dialog";
import { formatDate } from "@/lib/dates";
import type { SpaceSummary } from "@/features/spaces/types";
import { formatMoney } from "@/lib/money";
import { reverseGoalEntry } from "../actions";
import { reverseSharedGoalEntry } from "../shared-actions";
import type { GoalEntry } from "../types";
import { GoalEntryForm } from "./goal-entry-form";

type EntryProps = { entry: GoalEntry; space?: Pick<SpaceSummary, "id" | "currency"> };

export function GoalEntryActions({ entry, space }: EntryProps) {
  const dialog = useDialog<"correct" | "reverse">("correct");
  const amount = formatMoney(entry.amount, space?.currency ?? "PHP");
  const isReversing = dialog.kind === "reverse";
  return (
    <>
      <ActionMenu
        label={`${amount} ${entry.type}, ${formatDate(entry.entry_date)}`}
        actions={[
          { label: "Correct", icon: Pencil, onSelect: () => dialog.show("correct") },
          { label: "Reverse", icon: Undo2, onSelect: () => dialog.show("reverse") },
        ]}
      />
      <Dialog
        open={dialog.open}
        onOpenChange={dialog.setOpen}
        isConfirmation={isReversing}
        title={isReversing ? `Reverse this ${entry.type}?` : `Correct this ${entry.type}`}
        description={
          isReversing
            ? `${amount} ${entry.type === "deposit" ? "comes off" : "goes back into"} ${entry.goal_name}. The entry stays in the history, marked as reversed.`
            : "The original stays in the history, marked as corrected."
        }
      >
        {isReversing ? (
          <ReverseForm key={dialog.key} entry={entry} space={space} onClose={dialog.close} />
        ) : (
          <GoalEntryForm key={dialog.key} entry={entry} space={space} onClose={dialog.close} />
        )}
      </Dialog>
    </>
  );
}

function ReverseForm({ entry, space, onClose }: EntryProps & { onClose: () => void }) {
  const [id] = useState(() => crypto.randomUUID());
  return (
    <DialogForm
      action={space ? reverseSharedGoalEntry : reverseGoalEntry}
      submitLabel={`Reverse ${entry.type}`}
      pendingLabel="Reversing…"
      onClose={onClose}
    >
      <input type="hidden" name="id" value={id} />
      {space && <input type="hidden" name="spaceId" value={space.id} />}
      <input type="hidden" name="entryId" value={entry.id} />
    </DialogForm>
  );
}

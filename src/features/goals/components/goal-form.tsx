"use client";

import { useState } from "react";
import { ChoiceField } from "@/components/form/choice-field";
import { CoverField } from "@/components/form/cover-field";
import { DialogForm } from "@/components/form/dialog-form";
import { MoneyField } from "@/components/form/money-field";
import { SelectField } from "@/components/form/select-field";
import { TextAreaField } from "@/components/form/text-area-field";
import { TextField } from "@/components/form/text-field";
import { iconChoices } from "@/components/item-icon";
import type { SpaceSummary } from "@/features/spaces/types";
import { formatMoney, toPesoInput } from "@/lib/money";
import { createGoal, updateGoal } from "../actions";
import { goalCategories } from "../schemas";
import { createSharedGoal, updateSharedGoal } from "../shared-actions";
import type { GoalWithCover } from "../types";

const categoryOptions = Object.entries(goalCategories).map(([value, label]) => ({ value, label }));

/** Creates a goal, or edits the one passed in. With `space`, the goal belongs to that Shared Space. */
export function GoalForm({
  goal,
  space,
  onClose,
}: {
  goal?: GoalWithCover;
  space?: Pick<SpaceSummary, "id" | "currency">;
  onClose: () => void;
}) {
  const currency = space?.currency ?? "PHP";
  const [id] = useState(() => goal?.id ?? crypto.randomUUID());
  return (
    <DialogForm
      action={space ? (goal ? updateSharedGoal : createSharedGoal) : goal ? updateGoal : createGoal}
      submitLabel={goal ? "Save changes" : "Create goal"}
      pendingLabel="Saving…"
      onClose={onClose}
    >
      <input type="hidden" name="id" value={id} />
      {space && <input type="hidden" name="spaceId" value={space.id} />}
      <TextField name="name" label="Name" defaultValue={goal?.name} maxLength={80} autoComplete="off" />
      <MoneyField
        name="targetAmount"
        label="Target amount"
        currency={currency}
        defaultValue={goal && toPesoInput(goal.target_amount)}
        hint={
          goal && goal.balance > 0
            ? `${space ? "It holds" : "You’ve saved"} ${formatMoney(goal.balance, currency)}. A target at or below that marks the goal as completed.`
            : undefined
        }
      />
      {!goal && !space && (
        <MoneyField
          name="initialAmount"
          label="Already saved"
          optional
          hint="Recorded as the goal’s first deposit, dated today."
        />
      )}
      <TextField type="date" name="targetDate" label="Target date" optional defaultValue={goal?.target_date ?? ""} />
      <SelectField
        name="category"
        label="Category"
        options={categoryOptions}
        defaultValue={goal?.category ?? "other"}
      />
      <ChoiceField
        name="icon"
        label="Icon"
        shape="swatches"
        choices={iconChoices}
        defaultValue={goal?.icon ?? "target"}
      />
      <TextAreaField
        name="description"
        label="Description"
        optional
        maxLength={500}
        defaultValue={goal?.description}
      />
      <CoverField currentUrl={goal?.coverUrl ?? null} />
    </DialogForm>
  );
}

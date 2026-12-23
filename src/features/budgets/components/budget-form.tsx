"use client";

import { useState } from "react";
import { DialogForm } from "@/components/form/dialog-form";
import { MoneyField } from "@/components/form/money-field";
import { SelectField } from "@/components/form/select-field";
import { TextField } from "@/components/form/text-field";
import type { SpaceSummary } from "@/features/spaces/types";
import type { Category } from "@/features/transactions/types";
import { today } from "@/lib/dates";
import { toPesoInput } from "@/lib/money";
import { createBudget, updateBudget } from "../actions";
import { type BudgetPeriod, budgetPeriods, lastDayOf, nextPeriod } from "../period";
import { createSharedBudget, updateSharedBudget } from "../shared-actions";
import type { BudgetSummary } from "../types";

/**
 * Creates a budget, or edits the one passed in. `copyFrom` starts a new one for the period after it.
 * With a space it belongs to the space, which can also have weekly budgets and custom dates.
 */
export function BudgetForm({
  budget,
  copyFrom,
  categories,
  space,
  onClose,
}: {
  budget?: BudgetSummary;
  copyFrom?: BudgetSummary;
  categories: Category[];
  space?: Pick<SpaceSummary, "id" | "currency">;
  onClose: () => void;
}) {
  const start = budget ?? copyFrom;
  const [id] = useState(() => budget?.id ?? crypto.randomUUID());
  const [period, setPeriod] = useState<BudgetPeriod>(start?.period ?? "monthly");
  const [dates, setDates] = useState(() => {
    if (budget) return { startsOn: budget.starts_on, endsOn: budget.ends_on };
    if (copyFrom) return nextPeriod(copyFrom);
    const startsOn = `${today().slice(0, 8)}01`;
    return { startsOn, endsOn: lastDayOf("monthly", startsOn) ?? "" };
  });
  const categoryOptions = categories
    .filter((category) => category.type === "expense")
    .map(({ id: value, name: label }) => ({ value, label }));

  // A week or a month always ends on time. Custom dates keep the last day someone chose.
  const move = (nextStart: string, nextLength: BudgetPeriod) =>
    setDates(({ endsOn }) => ({ startsOn: nextStart, endsOn: lastDayOf(nextLength, nextStart) ?? endsOn }));

  const [create, update] = space ? [createSharedBudget, updateSharedBudget] : [createBudget, updateBudget];
  return (
    <DialogForm
      action={budget ? update : create}
      submitLabel={budget ? "Save changes" : "Create budget"}
      pendingLabel="Saving…"
      onClose={onClose}
    >
      <input type="hidden" name="id" value={id} />
      {space && <input type="hidden" name="spaceId" value={space.id} />}
      <TextField
        name="name"
        label="Name"
        maxLength={80}
        autoComplete="off"
        placeholder="Eating out"
        defaultValue={start?.name}
      />
      <SelectField
        name="categoryId"
        label="Category"
        options={[{ value: "", label: "Choose a category" }, ...categoryOptions]}
        defaultValue={start?.category_id ?? ""}
      />
      <MoneyField
        name="amount"
        label={space ? "Limit" : "Monthly limit"}
        currency={space?.currency}
        defaultValue={start && toPesoInput(start.amount)}
      />
      {space && (
        <SelectField
          name="period"
          label="Period"
          options={Object.entries(budgetPeriods).map(([value, label]) => ({ value, label }))}
          value={period}
          onChange={(event) => {
            const next = event.target.value as BudgetPeriod;
            setPeriod(next);
            move(dates.startsOn, next);
          }}
        />
      )}
      <div className="grid grid-cols-2 items-start gap-3">
        <TextField
          type="date"
          name="startsOn"
          label="First day"
          value={dates.startsOn}
          onChange={(event) => move(event.target.value, period)}
        />
        <TextField
          type="date"
          name="endsOn"
          label="Last day"
          value={dates.endsOn}
          onChange={(event) => setDates({ ...dates, endsOn: event.target.value })}
        />
      </div>
    </DialogForm>
  );
}

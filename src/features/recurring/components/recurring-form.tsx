"use client";

import { useState } from "react";
import { ChoiceField } from "@/components/form/choice-field";
import { DialogForm } from "@/components/form/dialog-form";
import { MoneyField } from "@/components/form/money-field";
import { SelectField } from "@/components/form/select-field";
import { TextAreaField } from "@/components/form/text-area-field";
import { TextField } from "@/components/form/text-field";
import type { PocketOption } from "@/features/pockets/types";
import { paymentMethods } from "@/features/transactions/schemas";
import type { Category } from "@/features/transactions/types";
import { today } from "@/lib/dates";
import { toPesoInput } from "@/lib/money";
import { addRecurring, updateRecurring } from "../actions";
import { frequencies, frequencyOf } from "../schedule";
import type { RecurringTransaction } from "../types";

export type RecurringOptions = { categories: Category[]; pockets: PocketOption[] };

/** Plans a recurring transaction, or edits the one passed in. Rendered only in an open dialog. */
export function RecurringForm({
  plan,
  categories,
  pockets,
  onClose,
}: RecurringOptions & { plan?: RecurringTransaction; onClose: () => void }) {
  const [id] = useState(() => plan?.id ?? crypto.randomUUID());
  const [type, setType] = useState<string>(plan?.type ?? "expense");
  const [frequency, setFrequency] = useState<string>(plan ? frequencyOf(plan) : "monthly");
  const [mode, setMode] = useState(plan?.is_automatic ? "automatic" : "ask");
  const openPockets = pockets.filter(({ archived_at, id }) => archived_at === null || id === plan?.pocket_id);
  return (
    <DialogForm
      action={plan ? updateRecurring : addRecurring}
      submitLabel={plan ? "Save changes" : "Plan it"}
      pendingLabel="Saving…"
      onClose={onClose}
    >
      <input type="hidden" name="id" value={id} />
      <ChoiceField
        name="type"
        label="Type"
        defaultValue={type}
        onValueChange={setType}
        choices={[
          { value: "expense", label: "Expense" },
          { value: "income", label: "Income" },
        ]}
      />
      <MoneyField name="amount" label="Amount" defaultValue={plan && toPesoInput(plan.amount)} />
      <TextField
        name="title"
        label="Description"
        maxLength={120}
        autoComplete="off"
        placeholder={type === "income" ? "Salary" : "Rent"}
        defaultValue={plan?.title}
      />
      {/* The key resets the choice when the type changes, because each type has its own categories. */}
      <SelectField
        key={type}
        name="categoryId"
        label="Category"
        options={[
          { value: "", label: "Choose a category" },
          ...categories.filter((category) => category.type === type).map(({ id, name }) => ({ value: id, label: name })),
        ]}
        defaultValue={plan?.type === type ? plan.category_id : ""}
      />
      <SelectField
        name="frequency"
        label="How often"
        value={frequency}
        onChange={(event) => setFrequency(event.target.value)}
        options={[
          ...Object.entries(frequencies).map(([value, { label }]) => ({ value, label })),
          { value: "custom", label: "Something else" },
        ]}
      />
      {frequency === "custom" && (
        <div className="grid grid-cols-2 gap-4">
          <TextField name="every" label="Every" inputMode="numeric" maxLength={3} defaultValue={String(plan?.every ?? 2)} />
          <SelectField
            name="unit"
            label="Unit"
            defaultValue={plan?.unit ?? "week"}
            options={[
              { value: "day", label: "Days" },
              { value: "week", label: "Weeks" },
              { value: "month", label: "Months" },
            ]}
          />
        </div>
      )}
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          type="date"
          name="startsOn"
          label="First day"
          defaultValue={plan?.starts_on ?? today()}
          hint="Days before today aren’t filled in."
        />
        <TextField type="date" name="endsOn" label="Last day" optional defaultValue={plan?.ends_on ?? ""} />
      </div>
      <SelectField
        name="remindDays"
        label="Tell me ahead"
        defaultValue={String(plan?.remind_days ?? 1)}
        options={[
          { value: "0", label: "No" },
          { value: "1", label: "1 day before" },
          { value: "3", label: "3 days before" },
          { value: "7", label: "7 days before" },
        ]}
      />
      <ChoiceField
        name="mode"
        label="On the day"
        defaultValue={mode}
        onValueChange={setMode}
        choices={[
          { value: "ask", label: "Ask me first" },
          { value: "automatic", label: "Record it" },
        ]}
        hint={
          mode === "automatic"
            ? "POCKET adds the transaction to your records on the day, without asking. It never pays anything or moves real money."
            : "It waits for you to check and record it. Until then it counts toward nothing."
        }
      />
      <SelectField
        name="paymentMethod"
        label="Payment method"
        optional
        options={[
          { value: "", label: "Not set" },
          ...Object.entries(paymentMethods).map(([value, label]) => ({ value, label })),
        ]}
        defaultValue={plan?.payment_method ?? ""}
      />
      {openPockets.length > 0 && (
        <SelectField
          name="pocketId"
          label={type === "income" ? "Put into pocket" : "Paid from pocket"}
          optional
          options={[
            { value: "", label: "No pocket" },
            ...openPockets.map(({ id, name, archived_at }) => ({ value: id, label: archived_at ? `${name} (archived)` : name })),
          ]}
          defaultValue={plan?.pocket_id ?? ""}
        />
      )}
      <TextAreaField name="notes" label="Notes" optional maxLength={500} defaultValue={plan?.notes} />
    </DialogForm>
  );
}

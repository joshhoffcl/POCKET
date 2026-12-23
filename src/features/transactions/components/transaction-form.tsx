"use client";

import { useState } from "react";
import { ChoiceField } from "@/components/form/choice-field";
import { DialogForm } from "@/components/form/dialog-form";
import { MoneyField } from "@/components/form/money-field";
import { SelectField } from "@/components/form/select-field";
import { TextAreaField } from "@/components/form/text-area-field";
import { TextField } from "@/components/form/text-field";
import type { PocketOption } from "@/features/pockets/types";
import { today } from "@/lib/dates";
import type { FormAction } from "@/lib/form-state";
import { formatPeso, toPesoInput } from "@/lib/money";
import { addTransaction, updateTransaction } from "../actions";
import { paymentMethods } from "../schemas";
import type { Category, TransactionRecord } from "../types";

const methodOptions = [
  { value: "", label: "Not set" },
  ...Object.entries(paymentMethods).map(([value, label]) => ({ value, label })),
];

type Start = Pick<
  TransactionRecord,
  "id" | "type" | "title" | "amount" | "category_id" | "occurred_on" | "payment_method" | "pocket_id" | "notes"
>;

/**
 * Records a transaction, or edits the one passed in. Rendered only in an open dialog.
 * With another `action`, `transaction` is only what the form starts with.
 */
export function TransactionForm({
  transaction,
  action = transaction ? updateTransaction : addTransaction,
  submitLabel,
  isTypeFixed = false,
  categories,
  pockets,
  onClose,
}: {
  transaction?: Start;
  action?: FormAction;
  submitLabel?: string;
  isTypeFixed?: boolean;
  categories: Category[];
  /** Without a balance only the name is shown. */
  pockets: (Omit<PocketOption, "balance"> & { balance: number | null })[];
  onClose: () => void;
}) {
  const [id] = useState(() => transaction?.id ?? crypto.randomUUID());
  const [type, setType] = useState<string>(transaction?.type ?? "expense");
  const categoryOptions = categories
    .filter((category) => category.type === type)
    .map(({ id: value, name: label }) => ({ value, label }));
  // An archived pocket is only offered on a transaction that already has it.
  const pocketOptions = pockets
    .filter((pocket) => pocket.archived_at === null || pocket.id === transaction?.pocket_id)
    .map((pocket) => ({
      value: pocket.id,
      label: pocket.archived_at
        ? `${pocket.name} (archived)`
        : pocket.balance === null
          ? pocket.name
          : `${pocket.name} (${formatPeso(pocket.balance)})`,
    }));
  return (
    <DialogForm
      action={action}
      submitLabel={submitLabel ?? (transaction ? "Save changes" : type === "income" ? "Record income" : "Record expense")}
      pendingLabel="Saving…"
      onClose={onClose}
    >
      <input type="hidden" name="id" value={id} />
      {isTypeFixed ? (
        <input type="hidden" name="type" value={type} />
      ) : (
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
      )}
      <MoneyField name="amount" label="Amount" defaultValue={transaction && toPesoInput(transaction.amount)} />
      <TextField
        name="title"
        label="Description"
        maxLength={120}
        autoComplete="off"
        placeholder={type === "income" ? "December pay" : "Lunch with the team"}
        defaultValue={transaction?.title}
      />
      {/* The key resets the choice when the type changes, because each type has its own categories. */}
      <SelectField
        key={type}
        name="categoryId"
        label="Category"
        options={[{ value: "", label: "Choose a category" }, ...categoryOptions]}
        defaultValue={transaction?.type === type ? transaction.category_id : ""}
      />
      <TextField type="date" name="date" label="Date" max={today()} defaultValue={transaction?.occurred_on ?? today()} />
      <SelectField
        name="paymentMethod"
        label="Payment method"
        optional
        options={methodOptions}
        defaultValue={transaction?.payment_method ?? ""}
      />
      {pocketOptions.length > 0 && (
        <SelectField
          name="pocketId"
          label={type === "income" ? "Put into pocket" : "Paid from pocket"}
          optional
          options={[{ value: "", label: "No pocket" }, ...pocketOptions]}
          defaultValue={transaction?.pocket_id ?? ""}
        />
      )}
      <TextAreaField name="notes" label="Notes" optional maxLength={500} defaultValue={transaction?.notes} />
    </DialogForm>
  );
}

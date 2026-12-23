"use client";

import { useState } from "react";
import { ChoiceField } from "@/components/form/choice-field";
import { DialogForm } from "@/components/form/dialog-form";
import { MoneyField } from "@/components/form/money-field";
import { SelectField } from "@/components/form/select-field";
import { TextAreaField } from "@/components/form/text-area-field";
import { TextField } from "@/components/form/text-field";
import type { SpacePerson, SpaceSummary } from "@/features/spaces/types";
import { today } from "@/lib/dates";
import { parsePeso, toPesoInput } from "@/lib/money";
import { addSharedTransaction, updateSharedTransaction } from "../shared-actions";
import type { Category, SharedTransaction } from "../types";
import { SplitFields } from "./split-fields";

/** Records a transaction in a space, or edits the one passed in. Rendered only in an open dialog. */
export function SharedTransactionForm({
  transaction,
  space,
  people,
  categories,
  onClose,
}: {
  transaction?: SharedTransaction;
  space: Pick<SpaceSummary, "id" | "currency">;
  /** Everyone who is or was in the space. */
  people: SpacePerson[];
  categories: Category[];
  onClose: () => void;
}) {
  const [id] = useState(() => transaction?.id ?? crypto.randomUUID());
  const [type, setType] = useState<string>(transaction?.type ?? "expense");
  const [amount, setAmount] = useState(transaction ? toPesoInput(transaction.amount) : "");

  // Someone who left can stay on a transaction that already names them, but not join a new one.
  const named = new Set([transaction?.paid_by, ...(transaction?.split_member_ids ?? [])]);
  const available = people.filter((person) => person.status === "active" || named.has(person.user_id));
  const payers = available.map((person) => ({
    value: person.user_id,
    label: `${person.full_name}${person.isMe ? " (you)" : person.status === "active" ? "" : " (no longer here)"}`,
  }));
  const payer = transaction ? (transaction.paid_by ?? "") : people.find((person) => person.isMe)?.user_id;

  return (
    <DialogForm
      action={transaction ? updateSharedTransaction : addSharedTransaction}
      submitLabel={transaction ? "Save changes" : type === "income" ? "Record income" : "Record expense"}
      pendingLabel="Saving…"
      onClose={onClose}
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="spaceId" value={space.id} />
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
      <TextField
        name="title"
        label="Title"
        maxLength={120}
        autoComplete="off"
        placeholder={type === "income" ? "Refund from the hotel" : "Groceries for the week"}
        defaultValue={transaction?.title}
      />
      <MoneyField
        name="amount"
        label="Amount"
        currency={space.currency}
        value={amount}
        onChange={(event) => setAmount(event.target.value)}
      />
      {/* The key resets the choice when the type changes, because each type has its own categories. */}
      <SelectField
        key={type}
        name="categoryId"
        label="Category"
        options={[
          { value: "", label: "Choose a category" },
          ...categories.filter((category) => category.type === type).map(({ id: value, name: label }) => ({ value, label })),
        ]}
        defaultValue={transaction?.type === type ? transaction.category_id : ""}
      />
      <TextField type="date" name="date" label="Date" max={today()} defaultValue={transaction?.occurred_on ?? today()} />
      <SelectField
        name="paidBy"
        label={type === "income" ? "Received by" : "Paid by"}
        options={payer ? payers : [{ value: "", label: "Former member" }, ...payers]}
        defaultValue={payer}
      />
      {type === "expense" && (
        <SplitFields
          people={available}
          transaction={transaction}
          amount={parsePeso(amount) || null}
          currency={space.currency}
        />
      )}
      <TextAreaField
        name="description"
        label="Description"
        optional
        maxLength={500}
        defaultValue={transaction?.description}
      />
      <TextAreaField name="notes" label="Notes" optional maxLength={500} defaultValue={transaction?.notes} />
    </DialogForm>
  );
}

"use client";

import { CircleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { use } from "react";
import { toast } from "sonner";
import { ActionForm, FormStateContext } from "@/components/form/action-form";
import { MoneyField } from "@/components/form/money-field";
import { SelectField } from "@/components/form/select-field";
import { TextAreaField } from "@/components/form/text-area-field";
import { TextField } from "@/components/form/text-field";
import type { PocketOption } from "@/features/pockets/types";
import { paymentMethods } from "@/features/transactions/schemas";
import type { Category } from "@/features/transactions/types";
import { today } from "@/lib/dates";
import { formatPeso, toPesoInput } from "@/lib/money";
import { confirmReceipt } from "../actions";
import { printedAmount } from "../matches";
import type { Reading, ReadingField } from "../reading";

/** Filled with what was read, or empty. Nothing is recorded until its owner sends it. */
export function ReceiptForm({
  id,
  reading,
  matches,
  categories,
  pockets,
}: {
  id: string;
  reading: Reading | null;
  /** Descriptions of records that may be the same purchase. */
  matches: string[];
  categories: Category[];
  pockets: PocketOption[];
}) {
  const router = useRouter();
  const check = (field: ReadingField) =>
    reading?.unsure.includes(field) ? "Hard to read. Check it against the photo." : undefined;
  // POCKET keeps pesos and converts nothing.
  const isInPesos = !reading || reading.currency === "PHP";
  const inPesos = (amount: number | null | undefined) => (isInPesos && amount ? toPesoInput(amount) : undefined);
  const openPockets = pockets.filter(({ archived_at }) => archived_at === null);
  return (
    <ActionForm
      action={confirmReceipt}
      submitLabel="Save as expense"
      pendingLabel="Saving…"
      onSuccess={({ message }) => {
        toast.success(message);
        router.push("/transactions");
      }}
    >
      <input type="hidden" name="id" value={id} />
      <TextField
        name="title"
        label="Merchant or description"
        maxLength={120}
        autoComplete="off"
        defaultValue={reading?.merchant}
        hint={check("merchant")}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <MoneyField
          name="amount"
          label="Total"
          defaultValue={inPesos(reading?.total)}
          hint={
            !isInPesos && reading.total
              ? `The receipt says ${printedAmount(reading.total, reading.currency)}. Enter what you paid in pesos.`
              : check("total")
          }
        />
        <TextField
          type="date"
          name="date"
          label="Date"
          max={today()}
          defaultValue={reading?.date ?? undefined}
          hint={check("date")}
        />
      </div>
      <SelectField
        name="categoryId"
        label="Category"
        options={[
          { value: "", label: "Choose a category" },
          ...categories.filter(({ type }) => type === "expense").map(({ id, name }) => ({ value: id, label: name })),
        ]}
        defaultValue={reading?.categoryId ?? ""}
        hint={reading?.categoryId ? "Suggested from the receipt. Change it if it doesn’t fit." : undefined}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField
          name="paymentMethod"
          label="Payment method"
          optional
          options={[
            { value: "", label: "Not set" },
            ...Object.entries(paymentMethods).map(([value, label]) => ({ value, label })),
          ]}
          defaultValue={reading?.paymentMethod ?? ""}
          hint={reading?.paymentMethod ? check("payment_method") : undefined}
        />
        {openPockets.length > 0 && (
          <SelectField
            name="pocketId"
            label="Paid from pocket"
            optional
            options={[
              { value: "", label: "No pocket" },
              ...openPockets.map(({ id, name, balance }) => ({ value: id, label: `${name} (${formatPeso(balance)})` })),
            ]}
          />
        )}
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <MoneyField name="tax" label="Tax in the total" optional defaultValue={inPesos(reading?.tax)} hint={check("tax")} />
        <TextField
          name="reference"
          label="Receipt number"
          optional
          maxLength={60}
          autoComplete="off"
          defaultValue={reading?.reference}
          hint={reading?.reference ? check("reference") : undefined}
        />
      </div>
      <TextAreaField name="notes" label="Notes" optional maxLength={500} />
      <Matches found={matches} />
    </ActionForm>
  );
}

function Matches({ found }: { found: string[] }) {
  const { errors } = use(FormStateContext);
  const matches = errors?.acceptMatches ?? found;
  if (matches.length === 0) return null;
  return (
    <div className="space-y-3 rounded-lg bg-accent px-4 py-3.5 text-sm text-accent-foreground">
      <p className="flex gap-2.5 font-medium">
        <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        This may already be recorded
      </p>
      <ul className="list-disc space-y-1 pl-10 wrap-anywhere">
        {matches.map((match) => (
          <li key={match}>{match}</li>
        ))}
      </ul>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 font-medium">
        <input
          type="checkbox"
          name="acceptMatches"
          aria-invalid={errors?.acceptMatches ? true : undefined}
          className="size-5 shrink-0 cursor-pointer accent-primary"
        />
        It’s another purchase, so save it too
      </label>
    </div>
  );
}

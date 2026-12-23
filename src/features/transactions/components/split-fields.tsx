"use client";

import { useState } from "react";
import { FieldNotes, useField } from "@/components/form/field";
import { SelectField } from "@/components/form/select-field";
import { Input } from "@/components/ui/input";
import type { SpacePerson } from "@/features/spaces/types";
import { type Currency, currencySymbol, formatMoney, toPesoInput } from "@/lib/money";
import { cn } from "@/lib/utils";
import { readSplit, type SplitMethod, splitMethods, splitShares } from "../split";
import type { SharedTransaction } from "../types";

const methodOptions = [
  { value: "", label: "Don’t split it" },
  ...Object.entries(splitMethods).map(([value, label]) => ({ value, label })),
];

/** Who shares an expense and how. Shows each share while typing. The database works out the saved ones. */
export function SplitFields({
  people,
  transaction,
  amount,
  currency,
}: {
  people: SpacePerson[];
  transaction?: SharedTransaction;
  /** Null until the amount above is valid. */
  amount: number | null;
  currency: Currency;
}) {
  const saved = transaction?.split_member_ids ?? [];
  const [method, setMethod] = useState<SplitMethod | "">(transaction?.split_method ?? "");
  const [chosen, setChosen] = useState(() => new Set(saved.length > 0 ? saved : people.map((person) => person.user_id)));
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      saved.map((id, index) => {
        const weight = transaction?.split_weights?.[index] ?? 1;
        return [id, transaction?.split_method === "shares" ? String(weight) : toPesoInput(weight)];
      }),
    ),
  );
  const { id, error } = useField("split");

  // People keep their saved places, because the first ones take the leftover centavos.
  const ordered = people.toSorted((a, b) => place(saved, a) - place(saved, b));
  const included = ordered.filter((person) => chosen.has(person.user_id));
  const valueOf = (person: SpacePerson) => values[person.user_id] ?? (method === "shares" ? "1" : "");
  const split =
    method && readSplit(method, included.map(valueOf), amount, (centavos) => formatMoney(centavos, currency));
  const shares = split && split.weights && amount ? splitShares(amount, split.weights) : null;

  return (
    <div className="space-y-4">
      <input
        type="hidden"
        name="split"
        value={
          method
            ? JSON.stringify({ method, people: included.map((person) => ({ id: person.user_id, value: valueOf(person) })) })
            : ""
        }
      />
      <SelectField
        name="splitMethod"
        label="Split"
        options={methodOptions}
        value={method}
        onChange={(event) => {
          setMethod(event.target.value as SplitMethod | "");
          setValues({});
        }}
      />
      {split && (
        <fieldset aria-describedby={error ? `${id}-error` : undefined} className="min-w-0">
          <legend className="mb-1 text-sm leading-none font-medium">Between</legend>
          <ul className="divide-y">
            {ordered.map((person) => {
              const name = person.isMe ? `${person.full_name} (you)` : person.full_name;
              const isIncluded = chosen.has(person.user_id);
              const share = shares?.[included.indexOf(person)];
              return (
                <li key={person.user_id} className="flex min-h-13 items-center gap-3 py-1">
                  <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 text-sm">
                    <input
                      type="checkbox"
                      checked={isIncluded}
                      onChange={() => setChosen((current) => current.symmetricDifference(new Set([person.user_id])))}
                      className="size-5 shrink-0 cursor-pointer accent-primary"
                    />
                    <span className="min-w-0 wrap-anywhere">{name}</span>
                  </label>
                  {isIncluded && method !== "equal" && (
                    <div className="relative w-28 shrink-0">
                      {method === "exact" && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-y-0 left-3 grid place-items-center text-sm text-muted-foreground"
                        >
                          {currencySymbol(currency)}
                        </span>
                      )}
                      <Input
                        inputMode={method === "shares" ? "numeric" : "decimal"}
                        autoComplete="off"
                        maxLength={18}
                        value={valueOf(person)}
                        onChange={(event) => setValues((current) => ({ ...current, [person.user_id]: event.target.value }))}
                        aria-label={`${{ exact: "Amount", percentage: "Percentage", shares: "Shares" }[method]} for ${name}`}
                        placeholder={method === "exact" ? "0.00" : "0"}
                        className={cn(
                          "h-11 bg-card px-3 text-right dark:bg-card",
                          method === "exact" && (currencySymbol(currency).length > 1 ? "pl-12" : "pl-8"),
                          method === "percentage" && "pr-8",
                        )}
                      />
                      {method === "percentage" && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-sm text-muted-foreground"
                        >
                          %
                        </span>
                      )}
                    </div>
                  )}
                  {method !== "exact" && (
                    <p className="w-24 shrink-0 text-right text-sm tabular-nums">
                      {isIncluded && share !== undefined ? formatMoney(share, currency) : ""}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
          <p role="status" className="pt-1 text-sm text-muted-foreground tabular-nums">
            {split.problem ?? (shares ? "The shares add up to the full amount." : "Enter an amount to see the shares.")}
          </p>
          <FieldNotes id={id} error={error} />
        </fieldset>
      )}
    </div>
  );
}

function place(saved: string[], person: SpacePerson): number {
  const index = saved.indexOf(person.user_id);
  return index === -1 ? saved.length : index;
}

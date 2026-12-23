import { z } from "zod";
import {
  calendarDay,
  optional,
  optionalText,
  pageNumber,
  pastDay,
  pesoAmount,
  recordId,
  requiredText,
} from "../../lib/validation.ts";
import { type SplitMethod, splitMethods } from "./split.ts";

/** The same list is a check constraint on `financial_transactions.payment_method`. */
export const paymentMethods = {
  cash: "Cash",
  "e-wallet": "E-wallet",
  "bank-transfer": "Bank transfer",
  "debit-card": "Debit card",
  "credit-card": "Credit card",
  other: "Other",
} as const;

export type PaymentMethod = keyof typeof paymentMethods;

export const transactionSchema = z.object({
  id: recordId,
  type: z.enum(["income", "expense"], "Choose income or expense."),
  title: requiredText(120, "Say what this was for."),
  amount: pesoAmount,
  categoryId: z.uuid("Choose a category."),
  date: pastDay,
  paymentMethod: optional(z.enum(Object.keys(paymentMethods) as [PaymentMethod, ...PaymentMethod[]], "Choose a method.")),
  pocketId: optional(recordId),
  notes: optionalText(500),
});

export const transactionFilterSchema = z.object({
  type: z.enum(["income", "expense"]).or(z.literal("")).catch(""),
  q: z.string().trim().max(80).catch(""),
  category: z.uuid().or(z.literal("")).catch(""),
  from: calendarDay.or(z.literal("")).catch(""),
  to: calendarDay.or(z.literal("")).catch(""),
  sort: z.enum(["newest", "oldest", "largest", "smallest"]).catch("newest"),
  page: pageNumber,
});
export type TransactionFilters = z.output<typeof transactionFilterSchema>;

/** What `SplitFields` puts in its hidden input. `readSplit` checks the typed values against the amount. */
const splitInput = z.object({
  method: z.enum(Object.keys(splitMethods) as [SplitMethod, ...SplitMethod[]]),
  people: z.array(z.object({ id: z.uuid(), value: z.string().max(20) })).max(200),
});

export const sharedTransactionSchema = transactionSchema.omit({ paymentMethod: true, pocketId: true }).extend({
  spaceId: recordId,
  paidBy: z.uuid("Choose who it was."),
  description: optionalText(500),
  split: z.string().default("").transform((text, context): z.output<typeof splitInput> | null => {
    if (text === "") return null;
    try {
      return splitInput.parse(JSON.parse(text));
    } catch {
      context.addIssue({ code: "custom", message: "Choose how to split this again." });
      return z.NEVER;
    }
  }),
});

export const settlementSchema = z.object({
  id: recordId,
  spaceId: recordId,
  transactionId: recordId,
  fromMember: recordId,
  amount: pesoAmount,
  date: pastDay,
  note: optionalText(300),
});

export const sharedTransactionFilterSchema = transactionFilterSchema.extend({
  member: z.uuid().or(z.literal("")).catch(""),
  status: z.enum(["unsplit", "unsettled", "settled", "voided"]).or(z.literal("")).catch(""),
});
export type SharedTransactionFilters = z.output<typeof sharedTransactionFilterSchema>;

/** The expense splitting tab: the same list, narrowed to split expenses. */
export const splitFilterSchema = sharedTransactionFilterSchema.extend({
  status: z.enum(["unsettled", "settled"]).catch("unsettled"),
});

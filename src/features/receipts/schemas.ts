import { optional, optionalText, pesoAmount } from "../../lib/validation.ts";
import { transactionSchema } from "../transactions/schemas.ts";

/** A checked receipt: an expense, plus what only a receipt has. */
export const receiptSchema = transactionSchema.omit({ type: true }).extend({
  tax: optional(pesoAmount),
  reference: optionalText(60),
});

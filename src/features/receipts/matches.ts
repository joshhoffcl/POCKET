import { formatDate } from "../../lib/dates.ts";
import { formatPeso } from "../../lib/money.ts";
import type { ReceiptMatch } from "./types.ts";

const reasons = {
  photo: "the same photo",
  reference: "the same receipt number",
  purchase: "the same amount, around the same day",
};

export function describeMatch({ reason, title, matched_amount: amount, matched_on: day }: ReceiptMatch): string {
  return title === null || amount === null || day === null
    ? `Another receipt that waits to be checked (${reasons[reason]})`
    : `${title}, ${formatPeso(amount)} on ${formatDate(day)} (${reasons[reason]})`;
}

/** An amount as a receipt shows it, in a currency POCKET may not keep. */
export const printedAmount = (hundredths: number, currency: string) =>
  `${currency} ${(hundredths / 100).toLocaleString("en-PH", { minimumFractionDigits: 2 })}`;

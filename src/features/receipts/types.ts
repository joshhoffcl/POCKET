import type { Reading } from "./reading";

export type Receipt = {
  id: string;
  created_at: string;
  /** Null when nothing was read from the photo yet. */
  reading: Reading | null;
  tax: number | null;
  reference: string;
  /** The expense it was confirmed as. Null while it waits to be checked. */
  transaction: {
    title: string;
    amount: number;
    occurred_on: string;
    voided_at: string | null;
    category: { name: string; icon: string };
  } | null;
};

/** An earlier record that may be the same purchase. Without a title when it is a receipt that still waits. */
export type ReceiptMatch = {
  reason: "photo" | "reference" | "purchase";
  title: string | null;
  matched_amount: number | null;
  matched_on: string | null;
};

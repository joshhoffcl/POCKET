import "server-only";
import { requireUser } from "@/features/auth/session";
import { signedUrls } from "@/lib/supabase/images";
import { listResult, pageRange } from "@/lib/supabase/list";
import { createClient } from "@/lib/supabase/server";
import { readingSchema } from "./reading";
import type { Receipt, ReceiptMatch } from "./types";

const columns =
  "id, created_at, reading, tax, reference, transaction:financial_transactions(title, amount, occurred_on, voided_at, category:transaction_categories(name, icon))";

type Row = Omit<Receipt, "reading"> & { reading: unknown };
const toReceipt = (row: Row): Receipt => ({ ...row, reading: readingSchema.nullable().catch(null).parse(row.reading) });

/** At most 20 can wait, so this is all of them. */
export async function getWaitingReceipts(): Promise<Receipt[]> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("receipts")
    .select(columns)
    .is("transaction_id", null)
    .order("created_at", { ascending: false })
    .overrideTypes<Row[], { merge: false }>();
  if (error) throw new Error(`Could not load your receipts (${error.code})`);
  return data.map(toReceipt);
}

export async function getSavedReceipts(page: number) {
  await requireUser();
  const supabase = await createClient();
  const response = await supabase
    .from("receipts")
    .select(columns, { count: "exact" })
    .not("transaction_id", "is", null)
    .order("created_at", { ascending: false })
    .order("id")
    .range(...pageRange(page))
    .overrideTypes<Row[], { merge: false }>();
  const { rows, total } = listResult(response, "your receipts");
  return { receipts: rows.map(toReceipt), total };
}

/** Null when it doesn't exist or is someone else's. The photo's address works for an hour. */
export async function getReceipt(id: string): Promise<(Receipt & { photoUrl: string | null }) | null> {
  const user = await requireUser();
  const supabase = await createClient();
  const path = photoPath(user.id, id);
  const [{ data, error }, urls] = await Promise.all([
    supabase.from("receipts").select(columns).eq("id", id).maybeSingle().overrideTypes<Row, { merge: false }>(),
    signedUrls("receipts", [path]),
  ]);
  if (error) throw new Error(`Could not load this receipt (${error.code})`);
  return data && { ...toReceipt(data), photoUrl: urls.get(path) ?? null };
}

export const photoPath = (userId: string, receiptId: string) => `${userId}/${receiptId}`;

/** Earlier records that may be the same purchase. */
export async function getMatches(
  receipt: string,
  { merchant, amount, date, reference }: { merchant: string; amount: number | null; date: string | null; reference: string },
): Promise<ReceiptMatch[]> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    // The generated types don't know that these may be null.
    .rpc("receipt_matches", { receipt, merchant, amount: amount!, occurred_on: date!, reference })
    .overrideTypes<ReceiptMatch[], { merge: false }>();
  if (error) throw new Error(`Could not look for duplicates (${error.code})`);
  return data;
}

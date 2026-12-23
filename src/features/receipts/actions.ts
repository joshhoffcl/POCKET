"use server";

import { createHash } from "node:crypto";
import { AiError, aiProblems } from "@/features/ai/provider";
import { withAi } from "@/features/ai/request";
import { requireUser } from "@/features/auth/session";
import { getCategories } from "@/features/transactions/data";
import { today } from "@/lib/dates";
import { type FormState, invalidFields } from "@/lib/form-state";
import { isJpeg, MAX_IMAGE_BYTES } from "@/lib/image";
import { saveResult } from "@/lib/supabase/save-result";
import { createClient } from "@/lib/supabase/server";
import { formValues, recordId } from "@/lib/validation";
import { getMatches, photoPath } from "./data";
import { describeMatch } from "./matches";
import { receiptInstructions, reportReceipt, toReading } from "./reading";
import { receiptSchema } from "./schemas";

const gone: FormState = { status: "error", message: "This receipt no longer exists. Reload the page." };

/** Stores a photo as a receipt that waits to be checked. Nothing is read or recorded yet. */
export async function uploadReceipt(formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const id = recordId.safeParse(formData.get("id"));
  const photo = formData.get("photo");
  if (!id.success || !(photo instanceof File)) return { status: "error", message: "Choose a photo of a receipt first." };
  if (photo.size > MAX_IMAGE_BYTES) return { status: "error", message: "This photo is too large. Try another one." };
  // The browser names the file type, so check the bytes as well.
  const bytes = new Uint8Array(await photo.arrayBuffer());
  if (!isJpeg(bytes)) return { status: "error", message: "That file isn’t a photo POCKET can use. Try a JPG or PNG." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("receipts")
    .insert({ id: id.data, image_hash: createHash("sha256").update(bytes).digest("hex") });
  const failed = "The photo wasn’t uploaded.";
  if (error) return saveResult(error, "Photo uploaded.", failed);
  const upload = await supabase.storage
    .from("receipts")
    .upload(photoPath(user.id, id.data), bytes, { contentType: "image/jpeg" });
  if (upload.error) {
    console.error("Receipt upload failed", { message: upload.error.message });
    await supabase.from("receipts").delete().eq("id", id.data);
    return { status: "error", message: `${failed} Try again in a minute.` };
  }
  return saveResult(null, "Photo uploaded.", failed);
}

/** Has the AI read the photo. What it finds only fills in the form that the person checks. */
export async function readReceipt(id: string): Promise<FormState> {
  const user = await requireUser();
  if (!recordId.safeParse(id).success) return gone;
  const supabase = await createClient();
  const { data: receipt } = await supabase.from("receipts").select("id").eq("id", id).is("transaction_id", null).maybeSingle();
  if (!receipt) return gone;
  const { data: photo } = await supabase.storage.from("receipts").download(photoPath(user.id, id));
  if (!photo) return { status: "error", message: "The photo couldn’t be opened. Try again in a minute." };

  const categories = (await getCategories()).filter(({ type }) => type === "expense");
  try {
    const reading = await withAi("receipts", [], async ({ provider, signal, onUse }) => {
      const reply = await provider.reply({
        instructions: receiptInstructions(categories.map(({ name }) => name), today()),
        turns: [{ from: "user", text: "Read this receipt.", jpeg: new Uint8Array(await photo.arrayBuffer()) }],
        functions: [reportReceipt],
        signal,
      });
      onUse(reply.tokensIn, reply.tokensOut);
      const report = reply.calls.find(({ name }) => name === reportReceipt.name);
      const found = report && toReading(report.input, { categories, today: today() });
      if (!found) throw new AiError("invalid");
      return found;
    });
    const { error } = await supabase.from("receipts").update({ reading }).eq("id", id);
    return saveResult(error, "Receipt read.", "What was read wasn’t saved.");
  } catch (error) {
    if (!(error instanceof AiError)) throw error;
    const reason = error.reason === "invalid" ? "The AI couldn’t read this photo." : aiProblems[error.reason][1];
    return { status: "error", message: `${reason} You can fill in the details yourself.` };
  }
}

/** Records the expense, once its owner has checked it. This is the only way a receipt becomes a transaction. */
export async function confirmReceipt(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const values = formValues(formData);
  const parsed = receiptSchema.safeParse(values);
  if (!parsed.success) return invalidFields(parsed.error);
  const { id, title, amount, categoryId, date, paymentMethod, pocketId, notes, tax, reference } = parsed.data;
  if (tax !== null && tax >= amount) {
    return { status: "error", errors: { tax: ["The tax has to be less than the total."] } };
  }
  if (values.acceptMatches !== "on") {
    const matches = await getMatches(id, { merchant: title, amount, date, reference });
    if (matches.length > 0) {
      return {
        status: "error",
        message: "This may already be recorded. If it’s another purchase, tick the box and save it again.",
        errors: { acceptMatches: matches.map(describeMatch) },
      };
    }
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("confirm_receipt", {
    receipt: id,
    title,
    amount,
    category_id: categoryId,
    occurred_on: date,
    // The generated types don't know that these may be null.
    payment_method: paymentMethod!,
    pocket_id: pocketId!,
    notes,
    tax: tax!,
    reference,
  });
  return saveResult(error, "Expense recorded.", "The expense wasn’t saved.");
}

/** Deletes the photo and what was read from it. An expense made from it stays. */
export async function deleteReceipt(_: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const id = recordId.safeParse(formData.get("id"));
  if (!id.success) return gone;
  const supabase = await createClient();
  const failed = "The receipt wasn’t deleted.";
  // The photo first: without its row, nobody would find it again.
  const removed = await supabase.storage.from("receipts").remove([photoPath(user.id, id.data)]);
  if (removed.error) {
    console.error(failed, { message: removed.error.message });
    return { status: "error", message: `${failed} Try again in a minute.` };
  }
  const { error } = await supabase.from("receipts").delete().eq("id", id.data);
  return saveResult(error, "Receipt deleted.", failed);
}

"use server";

import { requireUser } from "@/features/auth/session";
import type { FormState } from "@/lib/form-state";
import { saveResult } from "@/lib/supabase/save-result";
import { createClient } from "@/lib/supabase/server";

const FAILED = "Your account wasn’t deleted.";

/** The database checks again that the password was typed just now, and that no space loses its owner. */
export async function deleteAccount(_: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const password = String(formData.get("password") ?? "");
  if (!password) return { status: "error", errors: { password: ["Enter your password."] } };

  const supabase = await createClient();
  const proof = await supabase.auth.signInWithPassword({ email: user.email ?? "", password });
  if (proof.error?.code === "invalid_credentials") {
    return { status: "error", errors: { password: ["That isn’t your password."] } };
  }
  if (proof.error) {
    console.error("Password check failed", { code: proof.error.code, status: proof.error.status });
    return { status: "error", message: "We couldn’t check your password. Wait a few minutes, then try again." };
  }

  // Photos first: once the account is gone, nobody could remove them. The database lists up to 1,000 at a time.
  let files = await supabase.rpc("account_files");
  while (files.data && files.data.length > 0) {
    for (const [bucket, group] of Map.groupBy(files.data, (file) => file.bucket)) {
      const { data, error } = await supabase.storage.from(bucket).remove(group.map((file) => file.path));
      if (error || data.length === 0) {
        console.error("Deleting photos failed", { bucket, name: error?.name });
        return { status: "error", message: `${FAILED} Some photos couldn’t be removed. Try again in a minute.` };
      }
    }
    files = await supabase.rpc("account_files");
  }
  if (files.error) return saveResult(files.error, "", FAILED);

  const { error } = await supabase.rpc("delete_my_account");
  if (error) return saveResult(error, "", FAILED);
  await supabase.auth.signOut({ scope: "local" });
  return { status: "success" };
}

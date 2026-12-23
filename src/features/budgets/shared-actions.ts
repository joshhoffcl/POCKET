"use server";

import type { output } from "zod";
import { requireUser } from "@/features/auth/session";
import { type FormState, invalidFields } from "@/lib/form-state";
import { saveResult } from "@/lib/supabase/save-result";
import { createClient } from "@/lib/supabase/server";
import { formValues, recordId } from "@/lib/validation";
import { sharedBudgetSchema } from "./schemas";

// Budgets of a Shared Space. Row level security lets owners and admins write them.

const unknownRecord: FormState = { status: "error", message: "This no longer exists. Reload the page." };

const toColumns = (budget: output<typeof sharedBudgetSchema>) => ({
  name: budget.name,
  category_id: budget.categoryId,
  amount: budget.amount,
  period: budget.period,
  starts_on: budget.startsOn,
  ends_on: budget.endsOn,
});

export async function createSharedBudget(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = sharedBudgetSchema.safeParse(formValues(formData));
  if (!parsed.success) return invalidFields(parsed.error);
  const budget = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase
    .from("shared_budgets")
    .insert({ id: budget.id, space_id: budget.spaceId, ...toColumns(budget) });
  return saveResult(error, "Budget created.", "The budget wasn’t saved.");
}

export async function updateSharedBudget(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = sharedBudgetSchema.safeParse(formValues(formData));
  if (!parsed.success) return invalidFields(parsed.error);
  const budget = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase
    .from("shared_budgets")
    .update(toColumns(budget))
    .eq("id", budget.id)
    .eq("space_id", budget.spaceId)
    .select("id")
    .single();
  return saveResult(error, "Budget updated.", "Your changes weren’t saved.");
}

export async function archiveSharedBudget(_: FormState, formData: FormData): Promise<FormState> {
  return setArchivedAt(formData, new Date().toISOString(), "Budget archived.", "The budget wasn’t archived.");
}

export async function restoreSharedBudget(_: FormState, formData: FormData): Promise<FormState> {
  return setArchivedAt(formData, null, "Budget restored.", "The budget wasn’t restored.");
}

async function setArchivedAt(formData: FormData, archivedAt: string | null, saved: string, failed: string) {
  await requireUser();
  const id = recordId.safeParse(formData.get("id"));
  if (!id.success) return unknownRecord;
  const supabase = await createClient();
  const { error } = await supabase
    .from("shared_budgets")
    .update({ archived_at: archivedAt })
    .eq("id", id.data)
    .select("id")
    .single();
  return saveResult(error, saved, failed);
}

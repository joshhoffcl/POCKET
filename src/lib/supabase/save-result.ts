import "server-only";
import { revalidatePath } from "next/cache";
import type { FormState } from "@/lib/form-state";
import { type Currency, formatMoney } from "@/lib/money";

/** Rules the database enforces, by the name it raises. `shortfall` is how much money is missing. */
const reasons: Record<string, (shortfall: string) => string> = {
  insufficient_goal_balance: (shortfall) => `That is ${shortfall} more than the goal holds.`,
  goal_archived: () => "This goal is archived. Restore it first.",
  goal_not_found: () => "This goal no longer exists. Reload the page.",
  entry_not_found: () => "This entry no longer exists. Reload the page.",
  entry_not_reversible: () => "This entry was already reversed or corrected. Reload the page to see it.",
  not_your_entry: () => "Only the person who made this entry, an admin or the owner can change it.",
  transaction_voided: () => "This transaction was voided, so it can’t change. Reload the page to see it.",
  transaction_not_found: () => "This transaction no longer exists. Reload the page.",
  transaction_settled: () =>
    "Part of this expense is settled, so its amount, payer and split can’t change. Cancel its settlements first.",
  split_invalid: () => "This split doesn’t work. Check who is included and what each person’s part is.",
  split_total: () => "The parts don’t add up to the whole expense.",
  nothing_owed: () => "This person doesn’t owe anything for this expense. Reload the page.",
  not_your_settlement: () => "Only the two people settling, an admin or the owner can record this.",
  already_settled: () => "This share is already settled. Reload the page to see it.",
  settlement_too_large: (shortfall) => `That is ${shortfall} more than is still owed.`,
  settlement_cancelled: () => "This settlement was already cancelled. Reload the page to see it.",
  budgets_no_overlap: () =>
    "You already have a budget for this category on some of these days. Change the dates, or edit that budget.",
  shared_budgets_no_overlap: () =>
    "This space already has a budget for this category on some of these days. Change the dates, or edit that budget.",
  insufficient_pocket_balance: (shortfall) => `That would leave the pocket ${shortfall} short.`,
  pocket_archived: () => "This pocket is archived. Restore it first, or choose another one.",
  pocket_not_found: () => "This pocket no longer exists. Reload the page.",
  owner_only: () => "Only the space’s owner can do that.",
  owner_protected: () => "The owner can’t be changed or removed. They have to hand the space over first.",
  owner_must_transfer: () => "Make someone else the owner before you leave.",
  already_member: () => "This person is already in the space.",
  already_invited: () => "This address already has an open invitation. Make a new link for it below, or cancel it first.",
  member_not_found: () => "This person isn’t in the space any more. Reload the page.",
  invitation_not_found: () => "This invitation isn’t for the account you’re using.",
  invitation_used: () => "This invitation was already used or cancelled. Reload the page.",
  invitation_expired: () => "This invitation has expired. Ask for a new link.",
  space_archived: () => "This space is archived, so nothing in it can change. Its owner can restore it.",
  receipt_not_found: () => "This receipt no longer exists. Reload the page.",
  too_many_receipts: () => "20 receipts are waiting to be checked. Save or delete some of them first.",
  occurrence_not_found: () => "This was already recorded or skipped. Reload the page.",
  too_many_recurring: () => "You already have 100 recurring transactions. Delete one you no longer need first.",
  future_date: () => "Choose today or an earlier date.",
};

type DatabaseError = { code: string; message: string; details: string | null };

/** Turns the outcome of a write into what the form shows, and refreshes every page that shows money. */
export function saveResult(
  error: DatabaseError | null,
  saved: string,
  failed: string,
  currency: Currency = "PHP",
): FormState {
  // The browser picks each new row's id, so a repeated id is the same form arriving twice.
  const isRepeat = error?.code === "23505" && error.message.includes("_pkey");
  if (!error || isRepeat) {
    revalidatePath("/", "layout");
    return { status: "success", message: saved };
  }
  const reason =
    error.code === "23505" && error.message.includes("reverses_id")
      ? "entry_not_reversible"
      : error.code === "23P01"
        ? error.message.split('"')[1]
        : error.message;
  if (Object.hasOwn(reasons, reason)) {
    return { status: "error", message: reasons[reason](formatMoney(Number(error.details) || 0, currency)) };
  }
  if (error.code === "42501") {
    return { status: "error", message: "Your role in this space doesn’t allow that. Reload the page to see what you can do." };
  }
  if (error.code === "PGRST116") {
    return { status: "error", message: "This no longer exists, or you can’t change it any more. Reload the page." };
  }
  console.error(failed, { code: error.code });
  return { status: "error", message: `${failed} Try again in a minute.` };
}

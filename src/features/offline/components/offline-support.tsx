import { unstable_rethrow } from "next/navigation";
import { requireUser } from "@/features/auth/session";
import { getCategories } from "@/features/transactions/data";
import type { Category } from "@/features/transactions/types";
import { OfflineStatus } from "./offline-status";

/** In the shell of every signed-in page, so it must never take the page down. */
export async function OfflineSupport() {
  const { id } = await requireUser();
  let categories: Category[] | null = null;
  try {
    categories = await getCategories();
  } catch (error) {
    unstable_rethrow(error);
    console.error("Could not load the categories for offline use");
  }
  return <OfflineStatus owner={id} categories={categories} />;
}

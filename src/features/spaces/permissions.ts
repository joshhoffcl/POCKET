import type { SpaceSummary } from "./types";

/**
 * What to offer someone in a space. This only decides which buttons show: the database checks the
 * role again on every write. An archived space offers nothing but its own restore.
 */
export function permissions({ my_role, archived_at }: Pick<SpaceSummary, "my_role" | "archived_at">) {
  const isOpen = archived_at === null;
  return {
    isOwner: my_role === "owner",
    /** Settings, people, goals, budgets, and other people's records. */
    canManage: isOpen && (my_role === "owner" || my_role === "admin"),
    /** Their own contributions and transactions. */
    canRecord: isOpen && my_role !== "viewer",
  };
}

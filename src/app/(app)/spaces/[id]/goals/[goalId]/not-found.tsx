import { SearchX } from "lucide-react";
import { EmptyState } from "@/components/empty-state";

export default function SharedGoalNotFound() {
  return (
    <div className="rounded-2xl bg-card">
      <EmptyState
        icon={SearchX}
        title="Goal not found"
        description="The link may be wrong. Open Savings goals to see every goal in this space."
      />
    </div>
  );
}

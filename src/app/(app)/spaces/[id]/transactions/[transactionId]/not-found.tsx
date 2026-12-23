import { SearchX } from "lucide-react";
import { EmptyState } from "@/components/empty-state";

export default function SharedTransactionNotFound() {
  return (
    <div className="rounded-2xl bg-card">
      <EmptyState
        icon={SearchX}
        title="Transaction not found"
        description="The link may be wrong. Open Transactions to see everything recorded in this space."
      />
    </div>
  );
}

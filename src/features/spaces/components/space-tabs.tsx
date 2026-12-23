import { TabNav } from "@/components/tab-nav";

const tabs: [string, string][] = [
  ["", "Overview"],
  ["/goals", "Savings goals"],
  ["/transactions", "Transactions"],
  ["/splits", "Expense splitting"],
  ["/budgets", "Budgets"],
  ["/insights", "Insights"],
  ["/members", "Members"],
  ["/activity", "Activity"],
];

/** The space's own navigation. */
export function SpaceTabs({ spaceId }: { spaceId: string }) {
  return <TabNav label="Space" base={`/spaces/${spaceId}`} tabs={tabs} />;
}

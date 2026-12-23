"use client";

import { useSearchParams } from "next/navigation";
import { TabNav } from "@/components/tab-nav";

const tabs: [string, string][] = [
  ["", "Overview"],
  ["/spending", "Income and expenses"],
  ["/savings", "Savings"],
  ["/budgets", "Budgets"],
  ["/shared", "Shared"],
  ["/suggestions", "Suggestions"],
  ["/reports", "Reports"],
];

/** The chosen period stays while moving between the pages. */
export function InsightsTabs() {
  const searchParams = useSearchParams();
  const kept = new URLSearchParams();
  for (const name of ["period", "from", "to"]) {
    const value = searchParams.get(name);
    if (value) kept.set(name, value);
  }
  return <TabNav label="Insights" base="/insights" tabs={tabs} query={kept.size > 0 ? `?${kept}` : ""} />;
}

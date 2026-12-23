import { type ReactNode, Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { InsightsTabs } from "@/features/insights/components/insights-tabs";

export default function InsightsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-5">
      <PageHeader title="Insights" description="What your records say about your money." />
      <Suspense fallback={<div className="h-13" />}>
        <InsightsTabs />
      </Suspense>
      {children}
    </div>
  );
}

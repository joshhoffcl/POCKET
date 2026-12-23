import { ChevronDown, Lightbulb } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, useId } from "react";
import { tones } from "@/components/amount-progress";
import { DashboardSection } from "@/components/dashboard-section";
import { EmptyState } from "@/components/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { isAiSetUp } from "@/features/ai/config";
import { getAllowedAi } from "@/features/ai/data";
import { InsightsSkeleton } from "@/features/insights/components/insights-skeleton";
import { DismissButton, ExplainButton } from "@/features/suggestions/components/suggestion-buttons";
import { getSuggestions } from "@/features/suggestions/data";
import type { Suggestion } from "@/features/suggestions/suggestions";
import { formatDateTime } from "@/lib/dates";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Suggestions" };

export default function SuggestionsPage() {
  return (
    <Suspense fallback={<InsightsSkeleton />}>
      <Suggestions />
    </Suspense>
  );
}

async function Suggestions() {
  const [{ current, dismissed, missing, workedOutAt }, allowed] = await Promise.all([getSuggestions(), getAllowedAi()]);
  const canExplain = isAiSetUp() && allowed.has("suggestions");
  return (
    <div className="space-y-5">
      <p className="max-w-[75ch] text-sm text-muted-foreground">
        Worked out by fixed rules from your own records on {formatDateTime(workedOutAt)}. These are ideas to weigh, not
        financial advice.
        {isAiSetUp() && !canExplain && (
          <>
            {" "}
            AI can put them in other words if you{" "}
            <Link href="/settings#ai" className="font-medium text-primary underline underline-offset-4">
              turn that on in Settings
            </Link>
            .
          </>
        )}
      </p>
      {current.length > 0 ? (
        current.map((suggestion) => (
          <SuggestionCard key={suggestion.key} suggestion={suggestion} canExplain={canExplain} workedOutAt={workedOutAt} />
        ))
      ) : (
        <div className="rounded-2xl bg-card">
          <EmptyState
            icon={Lightbulb}
            title={dismissed.length > 0 ? "Nothing else to suggest right now" : "No suggestions yet"}
            description={
              dismissed.length > 0
                ? "You dismissed the rest. They are listed below."
                : "They show up once your records say enough. Goals with a deadline, budgets and a full month of records help."
            }
          />
        </div>
      )}
      {missing.length > 0 && (
        <DashboardSection title="What your records don’t say yet">
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground marker:text-ring">
            {missing.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </DashboardSection>
      )}
      {dismissed.length > 0 && (
        <DashboardSection title={`Dismissed (${dismissed.length})`}>
          <ul className="divide-y">
            {dismissed.map((suggestion) => (
              <li key={suggestion.key} className="flex items-center justify-between gap-4 py-4 first:pt-1 last:pb-1">
                <span className="min-w-0 text-sm wrap-anywhere">{suggestion.title}</span>
                <DismissButton suggestion={suggestion} isDismissed />
              </li>
            ))}
          </ul>
        </DashboardSection>
      )}
    </div>
  );
}

function SuggestionCard({
  suggestion,
  canExplain,
  workedOutAt,
}: {
  suggestion: Suggestion;
  canExplain: boolean;
  workedOutAt: string;
}) {
  const id = useId();
  const { key, title, explanation, figures, period, step, assumptions, progress } = suggestion;
  return (
    <article aria-labelledby={id} className="rounded-2xl bg-card p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <h2 id={id} className="min-w-0 text-base font-semibold wrap-anywhere">
          {title}
        </h2>
        <DismissButton suggestion={{ key, title }} isDismissed={false} />
      </div>
      <p className="mt-2 max-w-[70ch] text-sm">{explanation}</p>
      {progress && (
        <Progress
          value={Math.min(progress.value, 100)}
          aria-label={progress.label}
          aria-valuetext={progress.label}
          className={cn("mt-4 **:data-[slot=progress-track]:h-1.5", tones[progress.tone ?? "default"])}
        />
      )}
      <dl className="mt-4 grid gap-x-10 gap-y-2 text-sm sm:grid-cols-2">
        {figures.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="text-right font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 max-w-[70ch] text-sm">
        <span className="font-medium">What you could do:</span> {step.text}
      </p>
      <details className="group mt-2 text-sm">
        <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-1.5 text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
          How this was worked out
          <ChevronDown aria-hidden="true" className="size-4 transition-transform group-open:rotate-180" />
        </summary>
        <ul className="max-w-[75ch] list-disc space-y-1 pb-3 pl-5 text-muted-foreground marker:text-ring">
          <li>Records used: {period}.</li>
          {assumptions.map((text) => (
            <li key={text}>{text}</li>
          ))}
          <li>Worked out on {formatDateTime(workedOutAt)}.</li>
        </ul>
      </details>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Link href={step.href} className={cn(buttonVariants({ variant: "outline" }), "h-11 px-4")}>
          {step.label}
        </Link>
        {canExplain && <ExplainButton suggestion={{ key, title }} />}
      </div>
    </article>
  );
}

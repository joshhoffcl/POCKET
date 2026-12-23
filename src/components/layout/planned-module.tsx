import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "./page-header";

/** Honest stand-in for a module that has a route but no functionality yet. */
export function PlannedModule({
  title,
  phase,
  features,
}: {
  title: string;
  phase: number;
  features: string[];
}) {
  return (
    <>
      <PageHeader title={title} description={`Not built yet. Planned for Phase ${phase}.`} />
      <section aria-labelledby="planned" className="mt-6 max-w-xl rounded-2xl bg-card p-6">
        <h2 id="planned" className="text-base font-semibold">
          What you’ll be able to do here
        </h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm marker:text-ring">
          {features.map((feature) => (
            <li key={feature}>{feature}</li>
          ))}
        </ul>
        <Link href="/dashboard" className={buttonVariants({ size: "lg", className: "mt-6 px-4" })}>
          Back to dashboard
        </Link>
      </section>
    </>
  );
}

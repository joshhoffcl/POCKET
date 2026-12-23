import type { ReactNode } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { legal } from "@/config/legal";
import { formatDate } from "@/lib/dates";

/** Something only whoever runs POCKET, or their lawyer, can fill in. It has to stand out. */
export function Gap({ children }: { children: ReactNode }) {
  return <mark className="rounded bg-foreground px-1.5 py-0.5 text-background">[To add: {children}]</mark>;
}

export function Contact() {
  return legal.contactEmail ? (
    <a href={`mailto:${legal.contactEmail}`} className="font-medium underline underline-offset-4">
      {legal.contactEmail}
    </a>
  ) : (
    <Gap>contact email address</Gap>
  );
}

export const Operator = () => legal.operator ?? <Gap>name and address of whoever runs POCKET</Gap>;

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <article>
      <PageHeader title={title} description={`Version of ${formatDate(legal.version)}`} />
      {!legal.isReviewed && (
        <p role="note" className="mt-5 max-w-[72ch] rounded-lg bg-accent px-3.5 py-3 text-sm font-medium text-accent-foreground">
          This is a draft. A lawyer hasn’t reviewed it yet, and the marked parts still have to be filled in.
        </p>
      )}
      <div className="mt-8 max-w-[72ch] space-y-8 text-[0.9375rem] leading-relaxed [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:tracking-tight [&_li]:mt-1.5 [&_p+p]:mt-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:marker:text-ring">
        {children}
      </div>
    </article>
  );
}

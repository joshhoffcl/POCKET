import { CircleAlert, CircleCheck } from "lucide-react";
import type { ReactNode } from "react";
import type { FormState } from "@/lib/form-state";

/** Result of a form or link. The live region stays mounted so screen readers announce changes. */
export function FormMessage({ status = "success", children }: { status?: FormState["status"]; children?: ReactNode }) {
  const Icon = status === "error" ? CircleAlert : CircleCheck;
  return (
    <div aria-live={status === "error" ? "assertive" : "polite"} className="empty:hidden">
      {children && (
        <p className="flex animate-in gap-2.5 rounded-lg bg-accent px-3.5 py-3 text-sm font-medium text-accent-foreground duration-200 fade-in">
          <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span className="min-w-0 wrap-anywhere">{children}</span>
        </p>
      )}
    </div>
  );
}

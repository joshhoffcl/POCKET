import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActionForm } from "@/components/form/action-form";
import { PasswordField } from "@/components/form/password-field";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { resetPassword } from "@/features/auth/actions";
import { beganWithEmailLink } from "@/features/auth/email-link";
import { passwordRules } from "@/features/auth/schemas";
import { getClaims } from "@/features/auth/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Choose a new password" };

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<Skeleton className="h-72" />}>
      <ResetPassword />
    </Suspense>
  );
}

async function ResetPassword() {
  const claims = await getClaims();

  if (!beganWithEmailLink(claims?.amr)) {
    return (
      <>
        <PageHeader
          title="This reset link didn’t work"
          description="It may have expired, been used already, or been opened in a different browser from the one that asked for it."
        />
        <Link
          href={claims ? "/settings" : "/forgot-password"}
          className={cn(buttonVariants(), "mt-6 h-11 w-full")}
        >
          {claims ? "Send a new link from Settings" : "Get a new link"}
        </Link>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Choose a new password"
        description="You’ll be logged out everywhere, then you can log in with it."
      />
      <ActionForm action={resetPassword} submitLabel="Save new password" pendingLabel="Saving…" className="mt-6">
        <PasswordField name="password" label="New password" autoComplete="new-password" hint={passwordRules} />
        <PasswordField name="confirmPassword" label="Confirm new password" autoComplete="new-password" />
      </ActionForm>
    </>
  );
}

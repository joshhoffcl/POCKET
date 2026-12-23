import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { ActionForm } from "@/components/form/action-form";
import { TextField } from "@/components/form/text-field";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { resendVerification } from "@/features/auth/actions";
import { textLink } from "@/features/auth/components/text-link";
import { pendingInvitePath } from "@/features/auth/invite-cookie";
import { getPendingEmail } from "@/features/auth/pending-email";
import { getClaims } from "@/features/auth/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Confirm your email" };

export default function VerifyEmailPage({ searchParams }: PageProps<"/verify-email">) {
  return (
    <Suspense fallback={<Skeleton className="h-48" />}>
      <VerificationStatus searchParams={searchParams} />
    </Suspense>
  );
}

async function VerificationStatus({ searchParams }: Pick<PageProps<"/verify-email">, "searchParams">) {
  const { status } = await searchParams;

  if (status === "confirmed" && (await getClaims())) {
    const invitePath = pendingInvitePath(await cookies());
    return (
      <>
        <PageHeader title="Email confirmed" description="Your account is ready, and you’re logged in." />
        <Link href={invitePath ?? "/dashboard"} className={cn(buttonVariants(), "mt-6 h-11 w-full")}>
          {invitePath ? "See your invitation" : "Go to dashboard"}
        </Link>
      </>
    );
  }

  if (status === "other-browser") {
    return (
      <>
        <PageHeader
          title="Log in to continue"
          description="This link was already used, or it was opened in a different browser from the one you signed up in. Your email should be confirmed, so log in with your password."
        />
        <Link href="/login" className={cn(buttonVariants(), "mt-6 h-11 w-full")}>
          Log in
        </Link>
      </>
    );
  }

  const email = await getPendingEmail();
  return (
    <>
      {status === "expired" ? (
        <PageHeader
          title="That link didn’t work"
          description="It may have expired or been used already. Send yourself a new one."
        />
      ) : (
        <PageHeader
          title="Check your email"
          description={`Open the link we sent ${email ? `to ${email}` : "you"} to finish creating your account. It works for one hour.`}
        />
      )}
      <ActionForm
        action={resendVerification}
        submitLabel="Send a new link"
        pendingLabel="Sending…"
        variant={status === "expired" ? "default" : "outline"}
        className="mt-6"
      >
        <TextField name="email" label="Email" type="email" autoComplete="email" defaultValue={email} />
      </ActionForm>
      <p className="mt-8 text-sm text-muted-foreground">
        Already confirmed, or had an account before?{" "}
        <Link href="/login" className={textLink}>
          Log in
        </Link>
      </p>
    </>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActionForm } from "@/components/form/action-form";
import { FormMessage } from "@/components/form/form-message";
import { PasswordField } from "@/components/form/password-field";
import { TextField } from "@/components/form/text-field";
import { PageHeader } from "@/components/layout/page-header";
import { login } from "@/features/auth/actions";
import { textLink } from "@/features/auth/components/text-link";

export const metadata: Metadata = { title: "Log in" };

const notices: Record<string, string> = {
  "password-updated": "Password updated. Log in with your new one.",
  invited: "Log in with the address your invitation was sent to. No account yet? Create one with that address.",
  "account-deleted": "Your account is deleted, with everything in it.",
  "session-ended": "Your session ended. Log in to continue.",
};

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <>
      <PageHeader title="Log in to POCKET" />
      <Suspense>
        <Notice searchParams={searchParams} />
      </Suspense>
      <ActionForm action={login} submitLabel="Log in" pendingLabel="Logging in…" className="mt-6">
        <TextField name="email" label="Email" type="email" autoComplete="email" />
        <PasswordField name="password" label="Password" autoComplete="current-password" />
      </ActionForm>
      <p className="mt-4 text-sm">
        <Link href="/forgot-password" className={textLink}>
          Forgot your password?
        </Link>
      </p>
      <p className="mt-8 text-sm text-muted-foreground">
        New to POCKET?{" "}
        <Link href="/register" className={textLink}>
          Create an account
        </Link>
      </p>
    </>
  );
}

async function Notice({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const { notice } = await searchParams;
  const text = typeof notice === "string" ? notices[notice] : undefined;
  return (
    text && (
      <div className="mt-5">
        <FormMessage>{text}</FormMessage>
      </div>
    )
  );
}

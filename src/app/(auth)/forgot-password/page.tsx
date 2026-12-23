import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/form/action-form";
import { TextField } from "@/components/form/text-field";
import { PageHeader } from "@/components/layout/page-header";
import { requestPasswordReset } from "@/features/auth/actions";
import { textLink } from "@/features/auth/components/text-link";

export const metadata: Metadata = { title: "Forgot password" };

export default function ForgotPasswordPage() {
  return (
    <>
      <PageHeader
        title="Reset your password"
        description="We’ll email you a link to choose a new one. Open it in this browser."
      />
      <ActionForm action={requestPasswordReset} submitLabel="Send reset link" pendingLabel="Sending…" className="mt-6">
        <TextField name="email" label="Email" type="email" autoComplete="email" />
      </ActionForm>
      <p className="mt-8 text-sm text-muted-foreground">
        Remembered it?{" "}
        <Link href="/login" className={textLink}>
          Log in
        </Link>
      </p>
    </>
  );
}

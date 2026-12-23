import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/form/action-form";
import { CheckField } from "@/components/form/check-field";
import { PasswordField } from "@/components/form/password-field";
import { TextField } from "@/components/form/text-field";
import { PageHeader } from "@/components/layout/page-header";
import { register } from "@/features/auth/actions";
import { textLink } from "@/features/auth/components/text-link";
import { passwordRules } from "@/features/auth/schemas";

export const metadata: Metadata = { title: "Create an account" };

export default function RegisterPage() {
  return (
    <>
      <PageHeader title="Create your account" description="Track money you write down yourself. POCKET never connects to your bank or moves money." />
      <ActionForm action={register} submitLabel="Create account" pendingLabel="Creating account…" className="mt-6">
        <TextField name="fullName" label="Full name" autoComplete="name" />
        <TextField name="email" label="Email" type="email" autoComplete="email" />
        <PasswordField name="password" label="Password" autoComplete="new-password" hint={passwordRules} />
        <PasswordField name="confirmPassword" label="Confirm password" autoComplete="new-password" />
        <CheckField name="agreed">
          I’m 18 or older, I agree to the{" "}
          <Link href="/terms" target="_blank" className={textLink}>
            terms
          </Link>
          , and I’ve read the{" "}
          <Link href="/privacy" target="_blank" className={textLink}>
            privacy policy
          </Link>
          .
        </CheckField>
      </ActionForm>
      <p className="mt-8 text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className={textLink}>
          Log in
        </Link>
      </p>
    </>
  );
}

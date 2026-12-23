import { PageHeader } from "@/components/layout/page-header";

/** Shown instead of the sign-in forms until the project is connected to Supabase. */
export function SetupSteps() {
  return (
    <>
      <PageHeader title="Connect Supabase first" description="Sign-in is off because POCKET has no Supabase project yet." />
      <ol className="mt-6 list-decimal space-y-3 pl-5 text-sm marker:text-muted-foreground">
        <li>
          Copy <code>.env.example</code> to <code>.env.local</code>.
        </li>
        <li>
          In your Supabase project, open <strong>Connect</strong>. Copy the project URL into{" "}
          <code className="wrap-anywhere">NEXT_PUBLIC_SUPABASE_URL</code> and the publishable key into{" "}
          <code className="wrap-anywhere">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code>.
        </li>
        <li>Restart the app. The README covers the database and email settings.</li>
      </ol>
    </>
  );
}

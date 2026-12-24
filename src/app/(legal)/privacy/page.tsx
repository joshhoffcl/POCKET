import type { Metadata } from "next";
import Link from "next/link";
import { Contact, Gap, LegalPage, Operator } from "@/components/legal";
import { legal } from "@/config/legal";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "What POCKET keeps about you, who can see it, and how to get or delete it.",
};

const link = "font-medium underline underline-offset-4";

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy">
      <section>
        <h2>In short</h2>
        <ul>
          <li>POCKET keeps what you type in and the photos you add. It isn’t connected to your bank or e-wallet.</li>
          <li>Other users can’t see your personal records. People in a Shared Space see what is recorded there.</li>
          <li>There are no ads and no tracking, and we don’t sell your data.</li>
          <li>
            You can download your records or delete your account in{" "}
            <Link href="/settings" className={link}>
              Settings
            </Link>
            .
          </li>
        </ul>
      </section>
      <section>
        <h2>Who runs POCKET</h2>
        <p>
          <Operator /> runs POCKET and is responsible for your personal data. For questions or requests, write to{" "}
          <Contact />.
        </p>
      </section>
      <section>
        <h2>What we keep, and why</h2>
        <ul>
          <li>
            <strong>Your account:</strong> your name, email address and password, which terms you agreed to, and a photo if
            you add one. You need these to log in, and people in your spaces see your name and photo. Your password is
            scrambled, so nobody can read it.
          </li>
          <li>
            <strong>Your records:</strong> transactions, goals, budgets, pockets, notes, and a history of changes. We use
            them to work out your totals, reports and reminders.
          </li>
          <li>
            <strong>Receipts:</strong> the photos you add, and the tax and receipt number if you type them in.
          </li>
          <li>
            <strong>Shared Spaces:</strong> what members record, who recorded it, and the email addresses you invite.
          </li>
          <li>
            <strong>Technical data:</strong> when you logged in, and short-term logs that can include your IP address. These
            keep POCKET running and help stop abuse.
          </li>
        </ul>
        <p>
          The law lets us use this data because we need it to give you the service you signed up for, and to keep that
          service safe.
        </p>
      </section>
      <section>
        <h2>Who can see it</h2>
        <ul>
          <li>
            <strong>People in your Shared Spaces</strong> see the space’s records, your name and your photo. The owner and
            admins also see the email addresses of open invitations. Your personal records never appear there.
          </li>
          <li>
            <strong>We</strong> can open the database, but only do so to fix a problem, answer your request or follow the
            law.
          </li>
          <li>
            <strong>Supabase</strong> stores the database, photos and logins in{" "}
            {legal.dataRegion ?? <Gap>country of the database</Gap>}.
          </li>
          <li>
            <strong>Vercel</strong> runs the website.
          </li>
          <li>
            <strong>An email service</strong> sends the emails that confirm your address and reset your password.
          </li>
        </ul>
        <p>These companies can handle your data outside the Philippines. We stay responsible for it.</p>
      </section>
      <section>
        <h2>How long we keep it</h2>
        <ul>
          <li>We keep your records until you delete your account. That includes voided transactions, so totals add up.</li>
          <li>When you delete your account, your records and photos are deleted right away.</li>
          <li>
            If you shared a space, the others keep its records. Your name changes to “Former member”, but titles and notes
            you wrote stay.
          </li>
          <li>Copies in our backups are deleted within 30 days.</li>
        </ul>
      </section>
      <section>
        <h2>On your device</h2>
        <p>
          We use cookies only to keep you logged in, and to remember an invitation or your email address while you sign up.
        </p>
        <p>
          Your browser also remembers if you chose light or dark, and holds transactions you add offline until they are
          saved. Logging out deletes any that aren’t saved yet.
        </p>
      </section>
      <section>
        <h2>Your rights</h2>
        <p>You can:</p>
        <ul>
          <li>see and correct your data in POCKET</li>
          <li>download your records in Settings, and save your photos from their own pages</li>
          <li>delete your account</li>
          <li>ask what we hold about you and who received it</li>
          <li>object to how we use your data, or ask us to block or remove it</li>
          <li>ask for compensation if wrong use of your data harmed you</li>
        </ul>
        <p>
          To ask for any of these, write to <Contact />. You can also complain to the National Privacy Commission of the
          Philippines.
        </p>
      </section>
      <section>
        <h2>Security</h2>
        <p>
          Your data is encrypted on its way to POCKET, and every request is checked so people see only what they are allowed
          to. No service is perfectly safe. If a leak could seriously harm you, we will promptly tell you and the National
          Privacy Commission.
        </p>
      </section>
      <section>
        <h2>Age and changes</h2>
        <p>
          POCKET is for people aged 18 or older. If we make an important change to this policy, we will email you before it
          starts.
        </p>
      </section>
    </LegalPage>
  );
}

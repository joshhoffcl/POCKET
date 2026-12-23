import type { Metadata } from "next";
import Link from "next/link";
import { Contact, Gap, LegalPage, Operator } from "@/components/legal";
import { legal } from "@/config/legal";
import { aiFeatures } from "@/features/ai/features";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "What POCKET stores about you, who can see it, and how to get or delete it.",
};

const link = "font-medium underline underline-offset-4";

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy">
      <section>
        <h2>In short</h2>
        <ul>
          <li>POCKET stores what you type in and the photos you add. It has no connection to your bank or e-wallet.</li>
          <li>Your personal records are only for you. In a Shared Space, its members see what is recorded there.</li>
          <li>AI features are off until you turn them on, and everything else works without them.</li>
          <li>There are no ads and no tracking. Your data isn’t sold.</li>
          <li>
            You can download your data and delete your account yourself, in{" "}
            <Link href="/settings" className={link}>
              Settings
            </Link>
            .
          </li>
        </ul>
      </section>
      <section>
        <h2>Who is responsible</h2>
        <p>
          <Operator /> decides how POCKET uses your personal data. For questions or requests, write to <Contact />.
        </p>
        <p>
          <Gap>name or role of the person responsible for data protection</Gap>
        </p>
      </section>
      <section>
        <h2>What is stored, and why</h2>
        <ul>
          <li>
            <strong>Your account:</strong> name, email address, password, and a photo if you add one. You need them to log
            in, and so that people in your spaces recognise you. Your password is stored only in a form that can’t be read
            back.
          </li>
          <li>
            <strong>Your records:</strong> transactions, goals, budgets, pockets, recurring transactions, notes, and a log
            of changes to them. POCKET calculates your totals from these.
          </li>
          <li>
            <strong>Receipts:</strong> the photo and what was read from it, if you use the scanner.
          </li>
          <li>
            <strong>Shared Spaces:</strong> what members record there, who recorded it, and the email addresses you invite.
          </li>
          <li>
            <strong>Chats with the assistant,</strong> how often you used AI features, and which of them you agreed to.
          </li>
          <li>
            <strong>Technical data:</strong> when you logged in, and the short-lived logs our providers keep to run the
            service and stop abuse, which can include your IP address.
          </li>
        </ul>
        <p>
          We use this to provide the service you signed up for, and AI features only with your consent.{" "}
          <Gap>legal bases, confirmed by a lawyer</Gap>
        </p>
      </section>
      <section>
        <h2>Who can see it</h2>
        <ul>
          <li>
            <strong>Members of a Shared Space</strong> see its records, your name and your photo. The owner and admins also
            see the addresses of open invitations. Your personal transactions, goals and pockets never appear there.
          </li>
          <li>
            <strong>Supabase</strong> stores the database, the photos and the logins, in{" "}
            {legal.dataRegion ?? <Gap>country or region of the database</Gap>}.
          </li>
          <li>
            <strong>Vercel</strong> runs the website. <Gap>region, once hosting is set up</Gap>
          </li>
          <li>
            <strong>
              <Gap>email provider</Gap>
            </strong>{" "}
            sends the emails to confirm your address and reset your password.
          </li>
          <li>
            <strong>Google</strong> receives data only when you use an AI feature that you turned on.
          </li>
        </ul>
        <p>
          Some of them are outside the Philippines. <Gap>agreements with each provider, checked by a lawyer</Gap>
        </p>
      </section>
      <section>
        <h2>AI features</h2>
        <p>They use Google’s Gemini. You choose each one separately, and this is what it sends when you use it:</p>
        <ul>
          {Object.values(aiFeatures).map(({ label, sent }) => (
            <li key={label}>
              <strong>{label}:</strong> {sent}
            </li>
          ))}
        </ul>
        <p>
          Your name, email address, profile photo and password are never sent. POCKET asks Google not to store these
          requests. Google says it keeps them for a limited time to detect abuse, and doesn’t use what its paid service
          receives to improve its products.
        </p>
      </section>
      <section>
        <h2>How long it is kept</h2>
        <ul>
          <li>Your records stay until you delete your account. Voided transactions stay too, so totals can be traced.</li>
          <li>A chat is deleted 90 days after its last message, or when you delete it. So is the count of AI requests.</li>
          <li>
            When you delete your account, your records, photos and chats are deleted right away. Members of a space you
            shared keep its records, with “Former member” in place of your name. Notes and titles you wrote there stay.
          </li>
          <li>
            Backups can hold deleted data for a while longer. <Gap>how long, once backups are set up</Gap>
          </li>
        </ul>
      </section>
      <section>
        <h2>On your device</h2>
        <p>
          POCKET uses cookies only to keep you logged in, to remember an invitation while you sign up, and to remember which
          address is waiting for confirmation. Your browser also stores whether you chose light or dark, and transactions
          you add while offline until they are saved. Logging out removes those.
        </p>
      </section>
      <section>
        <h2>Your rights</h2>
        <p>
          You can see and correct your data in POCKET, download all of it, and delete it. You can turn off AI features at
          any time. You can also ask us what we hold about you, object to how it is used, or ask for it to be blocked: write
          to <Contact />. If you think your rights were ignored, you can complain to the National Privacy Commission of the
          Philippines.
        </p>
      </section>
      <section>
        <h2>Security</h2>
        <p>
          Data is encrypted on its way to POCKET, and the database itself checks on every request that you may see a record.
          No service is perfectly safe. If a breach puts you at serious risk, we will tell you and the authorities as the
          law requires.
        </p>
      </section>
      <section>
        <h2>Age and changes</h2>
        <p>
          POCKET is for people aged 18 or older. If this policy changes in a way that matters, we will tell you before it
          applies. <Gap>how people are told</Gap>
        </p>
      </section>
    </LegalPage>
  );
}

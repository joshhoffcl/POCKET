import type { Metadata } from "next";
import Link from "next/link";
import { Contact, Gap, LegalPage, Operator } from "@/components/legal";

export const metadata: Metadata = {
  title: "Terms of use",
  description: "What POCKET does, what it doesn’t do, and the rules for using it.",
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms of use">
      <section>
        <h2>What POCKET is</h2>
        <p>
          POCKET is a notebook for money. You write down what you earn, spend, save and plan, alone or with others, and it
          does the arithmetic. It is run by <Operator />.
        </p>
      </section>
      <section>
        <h2>What POCKET isn’t</h2>
        <ul>
          <li>It isn’t a bank, an e-wallet or a payment service. It never holds, receives or sends money.</li>
          <li>
            Balances are what you typed in. They aren’t checked against your bank or e-wallet, and can differ from what you
            really have.
          </li>
          <li>
            Recording a contribution, a transfer between pockets or a settlement moves no money. You still have to pay the
            other person yourself.
          </li>
          <li>It doesn’t give financial, tax or legal advice.</li>
        </ul>
      </section>
      <section>
        <h2>AI features</h2>
        <p>
          They are optional. Answers, receipt readings and explanations come from an AI and can be incomplete or wrong. They
          are information, not advice. Check them before you decide anything, and check every receipt before you save it. The
          AI can’t move money or change your records.
        </p>
      </section>
      <section>
        <h2>Your account</h2>
        <ul>
          <li>You have to be 18 or older, and use an email address that is yours.</li>
          <li>Keep your password to yourself. Tell us if someone else used your account.</li>
          <li>You can delete your account in Settings whenever you like.</li>
        </ul>
      </section>
      <section>
        <h2>Shared Spaces</h2>
        <ul>
          <li>Only invite people you trust. Everyone in a space sees everything recorded there.</li>
          <li>Records stay in the space when someone leaves it, so that the others’ totals still add up.</li>
          <li>What members owe each other is between them. POCKET only does the sums.</li>
        </ul>
      </section>
      <section>
        <h2>What isn’t allowed</h2>
        <p>
          Don’t try to reach other people’s data, disturb the service, use it for anything illegal, or store other people’s
          private information without their agreement. We may close accounts that do. <Gap>notice and appeal process</Gap>
        </p>
      </section>
      <section>
        <h2>What you write stays yours</h2>
        <p>We only use it to run POCKET for you, as the privacy policy describes.</p>
        <p>
          <Link href="/privacy" className="font-medium underline underline-offset-4">
            Read the privacy policy
          </Link>
        </p>
      </section>
      <section>
        <h2>If something goes wrong</h2>
        <p>
          We work to keep POCKET running and correct, but can’t promise that it is always available or free of mistakes.
          Download your data from time to time if you depend on it. <Gap>limits of liability, written by a lawyer</Gap>
        </p>
      </section>
      <section>
        <h2>Law, changes and contact</h2>
        <p>
          The law of the Philippines applies. <Gap>which courts, and how changes are announced</Gap> Questions? Write to{" "}
          <Contact />.
        </p>
      </section>
    </LegalPage>
  );
}

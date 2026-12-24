import type { Metadata } from "next";
import Link from "next/link";
import { Contact, LegalPage, Operator } from "@/components/legal";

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
          does the math. <Operator /> runs it. By creating an account, you agree to these terms.
        </p>
      </section>
      <section>
        <h2>What POCKET isn’t</h2>
        <ul>
          <li>It isn’t a bank, an e-wallet or a payment service. It never holds, receives or sends money.</li>
          <li>
            Balances come from what you type in. We don’t check them with your bank or e-wallet, so they can differ from
            what you really have.
          </li>
          <li>Recording a payment, transfer or contribution doesn’t move money. You still have to pay it yourself.</li>
          <li>It doesn’t give financial, tax or legal advice.</li>
        </ul>
      </section>
      <section>
        <h2>Your account</h2>
        <ul>
          <li>You must be 18 or older and use your own email address.</li>
          <li>Keep your password private. Tell us if someone else used your account.</li>
          <li>
            You can delete your account in Settings. If you own a Shared Space that others still use, make someone else the
            owner first.
          </li>
        </ul>
      </section>
      <section>
        <h2>Shared Spaces</h2>
        <ul>
          <li>Only invite people you trust. Everyone in a space sees everything recorded there.</li>
          <li>When someone leaves, their records stay, so the totals still add up.</li>
          <li>What members owe each other is between them. POCKET only does the math.</li>
        </ul>
      </section>
      <section>
        <h2>What isn’t allowed</h2>
        <ul>
          <li>Trying to see other people’s data</li>
          <li>Harming or overloading POCKET</li>
          <li>Using POCKET for anything illegal</li>
          <li>Storing other people’s private information without their permission</li>
        </ul>
        <p>
          If you break these rules, we may close your account. We will email you the reason first, unless we have to act
          right away. If you think we made a mistake, reply and we will look again.
        </p>
      </section>
      <section>
        <h2>What you write stays yours</h2>
        <p>We only use it to run POCKET for you, as the privacy policy explains.</p>
        <p>
          <Link href="/privacy" className="py-3 font-medium underline underline-offset-4">
            Read the privacy policy
          </Link>
        </p>
      </section>
      <section>
        <h2>If something goes wrong</h2>
        <p>
          We work to keep POCKET running and correct, but we can’t promise it will always be available or free of mistakes.
          If you depend on your records, download them from time to time.
        </p>
        <p>
          As far as the law allows, we aren’t responsible for losses caused by missing or wrong records, or by POCKET being
          unavailable. These terms don’t take away any rights the law gives you.
        </p>
      </section>
      <section>
        <h2>Law, changes and contact</h2>
        <p>
          The law of the Philippines applies, and its courts settle disputes. If we make an important change to these terms,
          we will email you before it starts. If you don’t agree with it, you can delete your account.
        </p>
        <p>
          Questions? Write to <Contact />.
        </p>
      </section>
    </LegalPage>
  );
}

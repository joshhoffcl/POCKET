import { ActionForm } from "@/components/form/action-form";
import { textLink } from "@/features/auth/components/text-link";
import { saveAiChoices } from "../actions";
import { type AiFeature, aiFeatures } from "../features";

/** Asks for each use of AI on its own, and says what it sends. Unticked means off. */
export function AiChoices({ allowed, submitLabel }: { allowed: Set<AiFeature>; submitLabel: string }) {
  return (
    <ActionForm action={saveAiChoices} submitLabel={submitLabel} pendingLabel="Saving…" buttonClassName="w-full sm:w-auto">
      <ul className="max-w-[72ch] space-y-4">
        {Object.entries(aiFeatures).map(([feature, { label, sent }]) => (
          <li key={feature}>
            <label className="flex cursor-pointer items-start gap-3 text-sm">
              <input
                type="checkbox"
                name={feature}
                defaultChecked={allowed.has(feature as AiFeature)}
                className="mt-0.5 size-5 shrink-0 cursor-pointer accent-primary"
              />
              <span className="min-w-0">
                <span className="font-medium">{label}</span>
                <span className="mt-1 block text-muted-foreground">
                  <span className="font-medium text-foreground">Sent to Google:</span> {sent}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div className="max-w-[72ch] space-y-3 border-t pt-5 text-sm">
        <ul className="list-disc space-y-1.5 pl-5 text-muted-foreground marker:text-ring">
          <li>Nothing is sent until you use one of these yourself. Everything else in POCKET works without them.</li>
          <li>
            Your name, email address, photo and password are never sent. Names you gave to goals, budgets and pockets are
            sent as you wrote them.
          </li>
          <li>
            The AI only reads and explains. It can’t move money, or add, change or delete a record. POCKET works out every
            amount itself.
          </li>
          <li>
            POCKET asks Google not to store these requests. Google says that it doesn’t use what its paid service receives
            to improve its products, and that it logs it for a limited time to detect abuse.{" "}
            <a href="https://ai.google.dev/gemini-api/terms" target="_blank" rel="noreferrer" className={textLink}>
              Google’s terms
            </a>
          </li>
          <li>
            POCKET keeps your chats so you can read them again, and deletes each one 90 days after its last message. You
            can delete them sooner, and turn all of this off whenever you like.
          </li>
        </ul>
        <p>
          By turning any of these on, you agree to POCKET sending what is described there to Google’s Gemini service, and
          you confirm that you’re 18 or older.
        </p>
      </div>
    </ActionForm>
  );
}

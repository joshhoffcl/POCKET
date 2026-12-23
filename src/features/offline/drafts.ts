import { z } from "zod";
import { type FormState, invalidFields } from "../../lib/form-state.ts";
import { formValues } from "../../lib/validation.ts";
import { transactionSchema } from "../transactions/schemas.ts";

const draftSchema = z.object({
  id: z.uuid(),
  /** Changes with every edit. */
  keptAt: z.string(),
  /** The form as it was filled in. */
  values: z.record(z.string(), z.string()),
  /** Why the server didn't take it. It isn't sent again until its owner decides. */
  problem: z.string().nullable(),
  /** The problem is only a possible duplicate, which its owner may save all the same. */
  canAccept: z.boolean(),
  isAccepted: z.boolean(),
});

/** A new transaction that is only on this device. It counts in no total until the server has it. */
export type Draft = z.output<typeof draftSchema>;

const accountSchema = z.object({
  owner: z.uuid(),
  categories: z.array(z.object({ id: z.string(), type: z.enum(["income", "expense"]), name: z.string(), icon: z.string() })),
});
/** Who uses this device, and the built-in categories. Nothing about their money. */
export type Account = z.output<typeof accountSchema>;

const MANY = 50;
const CHANGED = "pocket-device";
export const ACCOUNT = "pocket-account";
export const draftsKey = (owner: string) => `pocket-drafts:${owner}`;

function parse<T>(schema: z.ZodType<T>, text: string | null): T | null {
  try {
    return schema.safeParse(JSON.parse(text ?? "null")).data ?? null;
  } catch {
    return null;
  }
}
export const parseDrafts = (text: string | null): Draft[] => parse(z.array(draftSchema), text) ?? [];
export const parseAccount = (text: string | null): Account | null => parse(accountSchema, text);

export function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Throws when the browser doesn't allow or have room for it. */
function store(key: string, value: string | null) {
  if (value === null) localStorage.removeItem(key);
  else localStorage.setItem(key, value);
  window.dispatchEvent(new Event(CHANGED));
}

/** Other tabs fire `storage`, this one fires its own event. */
export function onStored(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(CHANGED, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(CHANGED, listener);
  };
}

export function changeDrafts(owner: string, change: (drafts: Draft[]) => Draft[]) {
  const drafts = change(parseDrafts(readStored(draftsKey(owner))));
  store(draftsKey(owner), drafts.length > 0 ? JSON.stringify(drafts) : null);
}

export const changeDraft = (owner: string, id: string, change: Partial<Draft>) =>
  changeDrafts(owner, (drafts) => drafts.map((draft) => (draft.id === id ? { ...draft, ...change } : draft)));

/** Takes a draft away, unless it was edited since `keptAt`. */
export const removeDraft = (owner: string, { id, keptAt }: Pick<Draft, "id" | "keptAt">) =>
  changeDrafts(owner, (drafts) => drafts.filter((draft) => draft.id !== id || draft.keptAt !== keptAt));

export function rememberAccount(account: Account) {
  try {
    const text = JSON.stringify(account);
    if (readStored(ACCOUNT) !== text) store(ACCOUNT, text);
  } catch {
    // Without storage there are no drafts, and everything else works.
  }
}

/** When logging out: the next person on this device finds nothing. */
export function forgetAccount() {
  const account = parseAccount(readStored(ACCOUNT));
  if (account) store(draftsKey(account.owner), null);
  store(ACCOUNT, null);
}

/** Keeps a new transaction, or an edited draft. Checked like on the server, which checks it again. */
export function keepDraft(formData: FormData): FormState {
  const values = formValues(formData);
  const parsed = transactionSchema.safeParse(values);
  if (!parsed.success) return invalidFields(parsed.error);
  const { id } = parsed.data;
  const failed: FormState = { status: "error", message: "This device can’t keep it. Try again once you’re online." };
  const account = parseAccount(readStored(ACCOUNT));
  if (!account) return failed;
  const others = parseDrafts(readStored(draftsKey(account.owner))).filter((draft) => draft.id !== id);
  if (others.length >= MANY) {
    return { status: "error", message: `${MANY} transactions already wait on this device. Go online to save them first.` };
  }
  try {
    changeDrafts(account.owner, () => [
      ...others,
      { id, keptAt: new Date().toISOString(), values, problem: null, canAccept: false, isAccepted: false },
    ]);
  } catch {
    return failed;
  }
  return { status: "success", message: "Kept on this device. It isn’t saved to POCKET until you’re online." };
}

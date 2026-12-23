import { z } from "zod";
import { today } from "./dates.ts";
import { parsePeso } from "./money.ts";

/** Integer centavos. The same limit is a check constraint on every amount column. */
export const MAX_AMOUNT = 100_000_000_000;

/** Created in the browser when a form opens, so sending the same form twice can't save it twice. */
export const recordId = z.uuid("Close this form and open it again.");

export const requiredText = (max: number, message: string) =>
  z.string(message).trim().min(1, message).max(max, `Keep it to ${max} characters.`);

export const optionalText = (max: number) => z.string().trim().max(max, `Keep it to ${max} characters.`).default("");

export const pesoAmount = z.string("Enter an amount.").transform((text, context) => {
  const centavos = parsePeso(text);
  if (centavos !== null && centavos >= 1 && centavos <= MAX_AMOUNT) return centavos;
  context.addIssue({
    code: "custom",
    message:
      centavos === null
        ? "Enter an amount, like 1,500 or 1500.50."
        : centavos < 1
          ? "Enter an amount above zero."
          : `Enter ${(MAX_AMOUNT / 100).toLocaleString("en-PH")} or less.`,
  });
  return z.NEVER;
});

/** The year limits catch dates like 0202, which a date input accepts while someone is typing. */
export const calendarDay = z.iso
  .date("Choose a date.")
  .refine((day) => day >= "2000-01-01" && day <= "2100-12-31", "Check the year.");

export const pastDay = calendarDay.refine((day) => day <= today(), "Choose today or an earlier date.");

/** An empty input means "not set". Otherwise the schema decides, with its own message. */
export const optional = <Output>(schema: z.ZodType<Output>) =>
  z
    .string()
    .default("")
    .transform((text, context): Output | null => {
      if (text.trim() === "") return null;
      const result = schema.safeParse(text);
      if (result.success) return result.data;
      context.addIssue({ code: "custom", message: result.error.issues[0].message });
      return z.NEVER;
    });

/** A page number from the URL. Anything odd becomes page 1. */
export const pageNumber = z.coerce.number().int().min(1).max(100_000).catch(1);

/** Text fields of a submitted form, ready for a schema. */
export function formValues(formData: FormData): Record<string, string> {
  return Object.fromEntries([...formData].filter((entry): entry is [string, string] => typeof entry[1] === "string"));
}

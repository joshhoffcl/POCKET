import { z } from "zod";
import {
  optional,
  optionalText,
  pageNumber,
  pastDay,
  pesoAmount,
  recordId,
  requiredText,
} from "../../lib/validation.ts";

/** The same list is a check constraint on `money_pockets.color`. */
export const pocketShades = {
  black: "Black",
  graphite: "Graphite",
  gray: "Grey",
  silver: "Silver",
  white: "White",
} as const;

export type PocketShade = keyof typeof pocketShades;

export const pocketSchema = z.object({
  id: recordId,
  name: requiredText(80, "Give the pocket a name."),
  description: optionalText(500),
  color: z.enum(Object.keys(pocketShades) as [PocketShade, ...PocketShade[]], "Choose a shade."),
  icon: z.string("Choose an icon.").regex(/^[a-z0-9-]{1,30}$/, "Choose an icon."),
  targetAmount: optional(pesoAmount),
  overspending: z.enum(["refuse", "allow"], "Choose one.").transform((choice) => choice === "allow"),
});

export const newPocketSchema = pocketSchema.extend({ initialAmount: optional(pesoAmount) });

export const pocketMoveSchema = z
  .object({
    id: recordId,
    kind: z.enum(["add", "take-out", "transfer"], "Close this form and open it again."),
    pocketId: recordId,
    otherPocketId: optional(recordId),
    amount: pesoAmount,
    date: pastDay,
    note: optionalText(300),
  })
  .refine(({ kind, pocketId, otherPocketId }) => kind !== "transfer" || (otherPocketId && otherPocketId !== pocketId), {
    path: ["otherPocketId"],
    message: "Choose the pocket to move money to.",
    // Shows this next to other problems instead of after them.
    when: () => true,
  });

export const pocketFilterSchema = z.object({
  status: z.enum(["active", "archived"]).catch("active"),
  q: z.string().trim().max(80).catch(""),
  sort: z.enum(["name", "balance", "newest"]).catch("name"),
  page: pageNumber,
});
export type PocketFilters = z.output<typeof pocketFilterSchema>;

export const pocketActivityFilterSchema = z.object({
  show: z.enum(["all", "spending", "moves"]).catch("all"),
  page: pageNumber,
});
export type PocketActivityFilters = z.output<typeof pocketActivityFilterSchema>;

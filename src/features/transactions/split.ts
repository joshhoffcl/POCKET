import { parsePeso } from "../../lib/money.ts";

/** The same list is a check constraint on `shared_transactions.split_method`. */
export const splitMethods = {
  equal: "Equally",
  exact: "Exact amounts",
  percentage: "Percentages",
  shares: "Shares",
} as const;
export type SplitMethod = keyof typeof splitMethods;

/**
 * Divides an amount by weight, to the centavo. Everyone gets their share rounded down, then the centavos left
 * over go one each to the largest remainders, first come first. `private.split_shares` in the database decides
 * what is saved. This is its twin, for showing the shares while someone types.
 */
export function splitShares(amount: number, weights: number[]): number[] {
  const total = weights.reduce((sum, weight) => sum + BigInt(weight), BigInt(0));
  const parts = weights.map((weight, place) => {
    const product = BigInt(amount) * BigInt(weight);
    return { place, share: product / total, rest: product % total };
  });
  let left = BigInt(amount) - parts.reduce((sum, part) => sum + part.share, BigInt(0));
  for (const part of parts.toSorted((a, b) => Number(b.rest - a.rest) || a.place - b.place)) {
    if (left <= 0) break;
    part.share++;
    left--;
  }
  return parts.map((part) => Number(part.share));
}

export type Split = { weights: number[]; problem?: undefined } | { problem: string; weights?: undefined };

/**
 * Turns what was typed beside each person into weights, or says what is wrong. `amount` is null while the
 * expense's own amount isn't valid yet. `format` shows centavos in the space's currency.
 */
export function readSplit(
  method: SplitMethod,
  values: string[],
  amount: number | null,
  format: (centavos: number) => string,
): Split {
  if (values.length === 0) return { problem: "Choose at least one person to split with." };
  if (method === "equal") return { weights: values.map(() => 1) };

  if (method === "shares") {
    const weights = values.map((value) => (/^\d{1,4}$/.test(value.trim()) ? Number(value) : 0));
    return weights.includes(0) ? { problem: "Give each person a whole number of shares, 1 or more." } : { weights };
  }

  // Percentages have up to two decimals as well, so the same reader turns them into hundredths of a percent.
  const weights = values.map((value) => parsePeso(value.trim().replace(/%$/, "")) ?? 0);
  if (weights.includes(0)) {
    return { problem: `Give each person ${method === "exact" ? "an amount" : "a percentage"} above zero.` };
  }
  const sum = weights.reduce((total, weight) => total + weight, 0);
  const target = method === "exact" ? amount : 10_000;
  if (target === null) return { problem: "Enter the expense’s amount first." };
  if (sum === target) return { weights };
  const show = method === "exact" ? format : (hundredths: number) => `${hundredths / 100}%`;
  return { problem: sum < target ? `${show(target - sum)} still to assign.` : `${show(sum - target)} too much.` };
}

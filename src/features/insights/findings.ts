import { formatDate, formatMonth, lastDayOfMonth } from "../../lib/dates.ts";
import { formatPeso, percentChange } from "../../lib/money.ts";
import type { CategoryTotal, Spending } from "./types.ts";

export type Finding = { title: string; detail: string };

/**
 * What the records support saying about someone's spending, the most telling first. Each finding needs enough
 * records behind it and gives the amounts it rests on. No advice, and no guess about the reason.
 */
export function spendingFindings(
  { current, previous, months, categories, days }: Spending,
  { to, compared }: { to: string; /** The period before, in words. */ compared: string },
): Finding[] {
  const findings: Finding[] = [];

  const change = percentChange(current.expenses, previous.expenses);
  if (change !== null && Math.abs(change) >= 5) {
    findings.push({
      title: `You spent ${Math.abs(change)}% ${change > 0 ? "more" : "less"} than before`,
      detail: `${formatPeso(current.expenses)}, against ${formatPeso(previous.expenses)} in ${compared}.`,
    });
  }

  // A category that moved by less than a twentieth of all spending isn't worth pointing out.
  const threshold = Math.max(current.expenses, previous.expenses) / 20;
  if (previous.expenses > 0 && categories.filter(({ type }) => type === "expense").length > 1) {
    const moved = categories
      .filter(({ type, amount, previous }) => type === "expense" && Math.abs(amount - previous) >= Math.max(threshold, 1))
      .sort((a, b) => difference(b) - difference(a));
    const up = moved.at(0);
    const down = moved.at(-1);
    if (up && difference(up) > 0) {
      findings.push({
        title: up.previous === 0 ? `${up.name} is new this time` : `${up.name} went up the most`,
        detail:
          up.previous === 0
            ? `${formatPeso(up.amount)}, and nothing in ${compared}.`
            : `${formatPeso(up.amount)}, ${formatPeso(difference(up))} more than in ${compared}.`,
      });
    }
    if (down && difference(down) < 0) {
      findings.push({
        title: `${down.name} went down the most`,
        detail: `${formatPeso(down.amount)}, ${formatPeso(-difference(down))} less than in ${compared}.`,
      });
    }
  }

  // The last month only counts towards a trend once it is over.
  const finished = months.filter(({ starts_on }) => lastDayOfMonth(starts_on.slice(0, 7)) <= to);
  const run = trend(finished.map(({ expenses }) => expenses));
  if (run) {
    const [first, last] = [finished.at(-run.length)!, finished.at(-1)!];
    findings.push({
      title: `Expenses ${run.isUp ? "rose" : "fell"} ${run.length - 1} months in a row`,
      detail: `From ${formatPeso(first.expenses)} in ${formatMonth(first.starts_on)} to ${formatPeso(last.expenses)} in ${formatMonth(last.starts_on)}.`,
    });
  }

  const withSpending = months.filter(({ expenses }) => expenses > 0);
  if (withSpending.length >= 3) {
    const highest = withSpending.reduce((most, month) => (month.expenses > most.expenses ? month : most));
    findings.push({
      title: `${formatMonth(highest.starts_on)} was the highest-spending month`,
      detail: `${formatPeso(highest.expenses)}, the most of the ${withSpending.length} months with expenses since ${formatMonth(months[0].starts_on)}.`,
    });
  }

  if (days.top && days.count >= 3) {
    findings.push({
      title: `${formatDate(days.top.day)} was the highest-spending day`,
      detail: `${formatPeso(days.top.amount)} of the ${formatPeso(current.expenses)} spent in this period.`,
    });
  }
  return findings;
}

const difference = ({ amount, previous }: CategoryTotal) => amount - previous;

/** How long the amounts at the end have only gone up, or only down. Three steps or more make a trend. */
function trend(amounts: number[]): { isUp: boolean; length: number } | null {
  const isUp = (amounts.at(-1) ?? 0) > (amounts.at(-2) ?? 0);
  let start = amounts.length - 1;
  while (start > 0 && amounts[start - 1] > 0 && (isUp ? amounts[start] > amounts[start - 1] : amounts[start] < amounts[start - 1])) {
    start--;
  }
  const length = amounts.length - start;
  return length >= 4 ? { isUp, length } : null;
}

import type { Facts } from "./facts.ts";

type Kind = "money" | "percent" | "rounded" | "plain";
type Figure = { text: string; value: number; kind: Kind; isTime: boolean };

const pattern =
  /(₱|\$|€|£|฿|\b(?:PHP|USD|EUR|GBP|SGD|HKD|AUD|THB|MYR|RM|P)\s?(?=\d))?\s?(\d[\d,]*(?:\.\d+)?)(?:(\s?(?:%|per ?cent\b))|(\s?(?:k|m|thousand|million|billion|libo|milyon)\b)|(\s?(?:pesos?|piso|centavos?|dollars?|euros?|pounds?|PHP|USD|EUR|GBP|SGD|HKD|AUD|THB|MYR)\b)|([\s-](?:days?|weeks?|months?|years?|times?|araw|linggo|buwan|taon|beses)\b))?/giu;

function figuresIn(text: string): Figure[] {
  return [...text.normalize("NFKC").matchAll(pattern)].map(([whole, symbol, digits, percent, rounded, unit, time]) => ({
    text: whole.trim(),
    value: Number(digits.replaceAll(",", "")),
    kind: rounded ? "rounded" : percent ? "percent" : symbol || unit ? "money" : "plain",
    isTime: Boolean(time),
  }));
}

/** Counting a handful of things that are listed is fine. Counting days or weeks is an estimate, which POCKET makes. */
const SMALL = 10;

/**
 * The figures in an answer that no fact contains, as they were written. Amounts and percentages must match a
 * fact exactly, and shortened amounts such as "12K" never do. A year or another bare number may also come
 * from the question.
 */
export function unbackedFigures(answer: string, facts: Facts[], question: string): string[] {
  const source = facts.flatMap(({ title, period, rows, notes }) => [title, period, ...rows.flat(), ...notes]).join("\n");
  const known = figuresIn(source);
  const values = (kind?: Kind) => new Set(known.filter((figure) => !kind || figure.kind === kind).map(({ value }) => value));
  const [money, percents, any] = [values("money"), values("percent"), values()];
  const asked = new Set(figuresIn(question).map(({ value }) => value));
  const inWords = answer.match(/\b(?:hundreds?|thousands?|millions?|billions?|libo|milyon)\b/giu) ?? [];
  const found = [
    ...figuresIn(answer)
      .filter(({ value, kind, isTime }) => {
        if (kind === "money") return !money.has(value);
        if (kind === "percent") return !percents.has(value);
        if (kind === "rounded") return true;
        if (any.has(value)) return false;
        return isTime || (!asked.has(value) && !(Number.isInteger(value) && value <= SMALL));
      })
      .map(({ text }) => text),
    ...inWords.filter((word) => !source.includes(word)),
  ];
  return [...new Set(found)];
}

/** Answers carry no links. One could only come from text that someone saved, such as a goal's name. */
export const hasLink = (text: string) => /https?:|www\.|\S@\S|\b[a-z0-9-]+\.(?:com|net|org|info|io|co|ph|me|app|xyz|site|link|shop|top|ly)\b/iu.test(text);

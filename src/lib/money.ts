/** What a Shared Space can keep its money in. All have two decimals. The same list is a check constraint. */
export const currencies = {
  PHP: "Philippine peso",
  USD: "US dollar",
  EUR: "Euro",
  GBP: "British pound",
  SGD: "Singapore dollar",
  HKD: "Hong Kong dollar",
  AUD: "Australian dollar",
  THB: "Thai baht",
  MYR: "Malaysian ringgit",
} as const;

export type Currency = keyof typeof currencies;

const formatters = new Map<string, Intl.NumberFormat>();

function formatter(currency: Currency, signDisplay: "auto" | "exceptZero") {
  const key = currency + signDisplay;
  let found = formatters.get(key);
  if (!found) {
    found = new Intl.NumberFormat("en-PH", { style: "currency", currency, signDisplay });
    formatters.set(key, found);
  }
  return found;
}

/** Amounts are integer centavos everywhere, matching the BIGINT columns. Pesos exist only as text. */
export function formatMoney(centavos: number, currency: Currency, { signed = false } = {}): string {
  if (!Number.isSafeInteger(centavos)) {
    throw new RangeError(`Expected integer centavos, received ${centavos}`);
  }
  return formatter(currency, signed ? "exceptZero" : "auto").format(centavos / 100);
}

/** Personal records are always in pesos. */
export const formatPeso = (centavos: number, options?: { signed?: boolean }) => formatMoney(centavos, "PHP", options);

const compactFormatters = new Map<Currency, Intl.NumberFormat>();

/** "₱12.5K", for chart axes only. Anything people read as a figure uses `formatMoney`. */
export function formatMoneyCompact(centavos: number, currency: Currency): string {
  let found = compactFormatters.get(currency);
  if (!found) {
    found = new Intl.NumberFormat("en-PH", {
      style: "currency",
      currency,
      notation: "compact",
      minimumFractionDigits: 0,
      maximumFractionDigits: 1,
    });
    compactFormatters.set(currency, found);
  }
  return found.format(centavos / 100);
}

/** "₱" or "HK$", for the edge of an input. */
export function currencySymbol(currency: Currency): string {
  return formatter(currency, "auto").formatToParts(0).find((part) => part.type === "currency")!.value;
}

/** Reads a typed amount ("₱1,500.50") into centavos. Null when it isn't one, so "1,50" is never guessed at. */
export function parsePeso(text: string): number | null {
  const match = /^₱?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{0,2}))?$/.exec(text.trim());
  if (!match) return null;
  const centavos = Number(match[1].replaceAll(",", "")) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(centavos) ? centavos : null;
}

/** The reverse of `parsePeso`, for prefilling a form. */
export function toPesoInput(centavos: number): string {
  return centavos % 100 === 0 ? String(centavos / 100) : (centavos / 100).toFixed(2);
}

/** Rounds down so a goal never reads 100% before it is fully funded. */
export function percentOf(part: number, whole: number): number {
  return whole > 0 ? Math.floor((part * 100) / whole) : 0;
}

export function describeChange(current: number, previous: number, currency: Currency = "PHP"): string {
  const difference = current - previous;
  if (difference === 0) return "No change";
  return `${formatMoney(Math.abs(difference), currency)} ${difference > 0 ? "more" : "less"}`;
}

/**
 * How much bigger or smaller, in whole percent. Null when a percentage says nothing: growth from zero or
 * from a negative figure, a change of sign, or more than ten times as much.
 */
export function percentChange(current: number, previous: number): number | null {
  if (previous <= 0 || current < 0) return null;
  const change = Math.round(((current - previous) * 100) / previous);
  return Math.abs(change) >= 1 && change <= 1000 ? change : null;
}

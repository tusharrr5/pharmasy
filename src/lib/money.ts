/**
 * Money is represented as an integer number of paise (1 rupee = 100 paise).
 * Values are parsed from strings digit-by-digit: no floating-point arithmetic
 * is ever applied to monetary amounts. The largest accepted value (₹1 billion
 * = 1e11 paise) is far below Number.MAX_SAFE_INTEGER.
 */

export const MAX_PAISE = 100_000_000_000;

export type MoneyParseResult =
  | { ok: true; paise: number | null; rounded: boolean }
  | { ok: false; error: string };

const MONEY_RE = /^(\d{1,12})(?:\.(\d+))?$/;

/** Parse a rupee amount such as "1,234.50", "₹ 12", "Rs. 7.5" into paise. Blank -> null. */
export function parseRupeesToPaise(input: unknown): MoneyParseResult {
  if (input === null || input === undefined) return { ok: true, paise: null, rounded: false };
  let s = String(input).trim();
  if (s === "") return { ok: true, paise: null, rounded: false };
  s = s.replace(/^(₹|rs\.?|inr)\s*/i, "").replace(/,/g, "").replace(/\s+/g, "");
  if (s.startsWith("-")) return { ok: false, error: "Amount cannot be negative" };
  if (s.startsWith("+")) s = s.slice(1);
  if (s.startsWith(".")) s = `0${s}`;
  // Spreadsheet numbers may be written in exponent form (e.g. 1.2E+2).
  if (/^\d+(\.\d+)?e[+-]?\d+$/i.test(s)) {
    const expanded = expandExponent(s);
    if (expanded === null) return { ok: false, error: "Invalid amount" };
    s = expanded;
  }
  const m = MONEY_RE.exec(s);
  if (!m) return { ok: false, error: "Invalid amount" };
  const rupees = m[1] ?? "0";
  const fraction = m[2] ?? "";
  let paise = Number(rupees) * 100 + Number((fraction + "00").slice(0, 2));
  let rounded = false;
  if (fraction.length > 2) {
    // Round half up on the third decimal digit (string based, exact).
    const third = Number(fraction[2]);
    if (third >= 5) paise += 1;
    rounded = /[1-9]/.test(fraction.slice(2));
  }
  if (!Number.isSafeInteger(paise) || paise > MAX_PAISE) return { ok: false, error: "Amount is too large" };
  return { ok: true, paise, rounded };
}

function expandExponent(s: string): string | null {
  const [mantissa = "", expPart = "0"] = s.toLowerCase().split("e");
  const exp = Number(expPart);
  if (!Number.isInteger(exp) || Math.abs(exp) > 15) return null;
  const [intPart = "0", fracPart = ""] = mantissa.split(".");
  const digits = intPart + fracPart;
  const point = intPart.length + exp;
  if (point <= 0) return `0.${"0".repeat(-point)}${digits}`;
  if (point >= digits.length) return (digits + "0".repeat(point - digits.length)).replace(/^0+(?=\d)/, "");
  return `${digits.slice(0, point)}.${digits.slice(point)}`.replace(/^0+(?=\d)/, "");
}

const groupFormatter = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

/** Format paise as "₹1,23,456.50" using Indian digit grouping. Integer maths only. */
export function formatPaise(paise: number | null | undefined, opts: { symbol?: boolean } = {}): string {
  if (paise === null || paise === undefined) return "";
  if (!Number.isSafeInteger(paise)) throw new Error("paise must be a safe integer");
  const negative = paise < 0;
  const abs = Math.abs(paise);
  const rupees = Math.trunc(abs / 100);
  const fraction = String(abs % 100).padStart(2, "0");
  const body = `${groupFormatter.format(rupees)}.${fraction}`;
  return `${negative ? "-" : ""}${opts.symbol === false ? "" : "₹"}${body}`;
}

/** Plain decimal string ("1234.50") suitable for CSV export. */
export function paiseToDecimalString(paise: number | null | undefined): string {
  if (paise === null || paise === undefined) return "";
  const abs = Math.abs(paise);
  return `${paise < 0 ? "-" : ""}${Math.trunc(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/** Integer sum of paise amounts (exact). */
export function sumPaise(values: Array<number | null | undefined>): number {
  let total = 0;
  for (const v of values) {
    if (v === null || v === undefined) continue;
    if (!Number.isSafeInteger(v)) throw new Error("paise must be a safe integer");
    total += v;
  }
  return total;
}

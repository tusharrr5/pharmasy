/** All displayed dates use India Standard Time (Asia/Kolkata). */
export const IST_TIMEZONE = "Asia/Kolkata";

export type Locale = "en" | "hi";

const localeTag = (l: Locale) => (l === "hi" ? "hi-IN" : "en-IN");

export function formatDateTimeIST(value: string | Date | null | undefined, locale: Locale = "en"): string {
  if (!value) return "";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(localeTag(locale), {
    timeZone: IST_TIMEZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(d) + " IST";
}

export function formatDateIST(value: string | Date | null | undefined, locale: Locale = "en"): string {
  if (!value) return "";
  // Plain calendar dates ("2027-08-31") must not shift across time zones.
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-").map(Number) as [number, number, number];
    return new Intl.DateTimeFormat(localeTag(locale), { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" })
      .format(new Date(Date.UTC(y, m - 1, d)));
  }
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(localeTag(locale), { timeZone: IST_TIMEZONE, day: "numeric", month: "short", year: "numeric" }).format(d);
}

/** Expiry dates are shown as month/year, as printed on medicine packs. */
export function formatExpiry(value: string | null | undefined, locale: Locale = "en"): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const [y, m] = value.split("-").map(Number) as [number, number];
  return new Intl.DateTimeFormat(localeTag(locale), { timeZone: "UTC", month: "short", year: "numeric" })
    .format(new Date(Date.UTC(y, m - 1, 1)));
}

export type ExpiryStatus = "valid" | "near" | "expired" | "none";

/**
 * Expiry status of one batch, evaluated in IST. Stored expiry dates are calendar dates;
 * month-only expiries are stored as the last day of that month, so nothing is invented here.
 *   expired: before today · near: today … today + nearDays · valid: later · none: not published
 */
export function expiryStatus(value: string | null | undefined, nearDays: number, now: Date = new Date()): ExpiryStatus {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "none";
  const today = todayIST(now);
  if (value < today) return "expired";
  const [y, m, d] = today.split("-").map(Number) as [number, number, number];
  const limit = new Date(Date.UTC(y, m - 1, d + Math.max(0, nearDays))).toISOString().slice(0, 10);
  return value <= limit ? "near" : "valid";
}

/** Today's calendar date in IST as YYYY-MM-DD. */
export function todayIST(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: IST_TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export type StockFreshness = "never" | "current" | "due" | "overdue";

/**
 * Freshness of the public stock list.
 *   current : confirmed within (interval - 1) days
 *   due     : the interval ends within one day
 *   overdue : older than the configured interval
 */
export function stockFreshness(lastConfirmedAt: string | null | undefined, intervalDays: number, now: Date = new Date()): {
  status: StockFreshness;
  daysSince: number | null;
  nextDueAt: Date | null;
} {
  if (!lastConfirmedAt) return { status: "never", daysSince: null, nextDueAt: null };
  const last = new Date(lastConfirmedAt);
  if (Number.isNaN(last.getTime())) return { status: "never", daysSince: null, nextDueAt: null };
  const msPerDay = 86_400_000;
  const elapsed = now.getTime() - last.getTime();
  const daysSince = Math.max(0, Math.floor(elapsed / msPerDay));
  const nextDueAt = new Date(last.getTime() + intervalDays * msPerDay);
  let status: StockFreshness = "current";
  if (now.getTime() > nextDueAt.getTime()) status = "overdue";
  else if (nextDueAt.getTime() - now.getTime() <= msPerDay) status = "due";
  return { status, daysSince, nextDueAt };
}

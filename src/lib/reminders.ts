import { stockFreshness } from "@/lib/dates";

export type ReminderCandidate = {
  enabled: boolean;
  notifyEmails: string[];
  intervalDays: number;
  reminderWeekday: number; // 0 = Sunday, in Asia/Kolkata
  lastConfirmedAt: string | null;
  lastReminderSentAt: string | null;
};

export type ReminderDecision = { send: false; reason: string } | { send: true; status: "never" | "due" | "overdue" | "weekly" };

/** Weekday (0–6) of an instant in India Standard Time. */
export function weekdayIST(d: Date): number {
  return new Date(d.getTime() + 330 * 60_000).getUTCDay();
}

/**
 * Decide whether to email a reminder. Sends on the configured weekday, and on
 * any day once the list is overdue, but never more than once per ~20 hours.
 */
export function shouldSendReminder(c: ReminderCandidate, now: Date = new Date()): ReminderDecision {
  if (!c.enabled) return { send: false, reason: "disabled" };
  if (c.notifyEmails.length === 0) return { send: false, reason: "no recipients" };
  if (c.lastReminderSentAt && now.getTime() - new Date(c.lastReminderSentAt).getTime() < 20 * 3_600_000) {
    return { send: false, reason: "recently sent" };
  }
  const f = stockFreshness(c.lastConfirmedAt, c.intervalDays, now);
  if (f.status === "overdue" || f.status === "never") return { send: true, status: f.status };
  if (weekdayIST(now) === c.reminderWeekday) return { send: true, status: f.status === "due" ? "due" : "weekly" };
  if (f.status === "due") return { send: true, status: "due" };
  return { send: false, reason: "not due" };
}

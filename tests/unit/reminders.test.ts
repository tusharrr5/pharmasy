import { describe, expect, it } from "vitest";
import { shouldSendReminder, weekdayIST } from "@/lib/reminders";

const base = { enabled: true, notifyEmails: ["owner@example.com"], intervalDays: 7, reminderWeekday: 1, lastReminderSentAt: null };
// 2026-12-14 is a Monday. 03:30 UTC = 09:00 IST.
const monday = new Date("2026-12-14T03:30:00Z");
const tuesday = new Date("2026-12-15T03:30:00Z");

describe("reminder schedule", () => {
  it("computes the weekday in IST, not UTC", () => {
    expect(weekdayIST(new Date("2026-12-13T19:00:00Z"))).toBe(1); // 00:30 IST Monday
    expect(weekdayIST(new Date("2026-12-13T18:00:00Z"))).toBe(0); // 23:30 IST Sunday
  });
  it("sends on the configured weekday", () => {
    expect(shouldSendReminder({ ...base, lastConfirmedAt: "2026-12-12T05:00:00Z" }, monday)).toEqual({ send: true, status: "weekly" });
  });
  it("does not nag on other days while the list is current", () => {
    expect(shouldSendReminder({ ...base, lastConfirmedAt: "2026-12-12T05:00:00Z" }, tuesday)).toMatchObject({ send: false });
  });
  it("sends on any day once overdue or never published", () => {
    expect(shouldSendReminder({ ...base, lastConfirmedAt: "2026-12-01T05:00:00Z" }, tuesday)).toEqual({ send: true, status: "overdue" });
    expect(shouldSendReminder({ ...base, lastConfirmedAt: null }, tuesday)).toEqual({ send: true, status: "never" });
  });
  it("sends at most once per ~day, and never when disabled or without recipients", () => {
    expect(shouldSendReminder({ ...base, lastConfirmedAt: null, lastReminderSentAt: "2026-12-15T00:00:00Z" }, tuesday)).toMatchObject({ send: false, reason: "recently sent" });
    expect(shouldSendReminder({ ...base, enabled: false, lastConfirmedAt: null }, tuesday)).toMatchObject({ send: false });
    expect(shouldSendReminder({ ...base, notifyEmails: [], lastConfirmedAt: null }, tuesday)).toMatchObject({ send: false });
  });
});

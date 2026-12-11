import { describe, expect, it } from "vitest";
import { formatDateIST, formatDateTimeIST, formatExpiry, stockFreshness, todayIST } from "@/lib/dates";

describe("IST date handling", () => {
  it("formats timestamps in Asia/Kolkata", () => {
    // 20:00 UTC is 01:30 the next day in IST.
    expect(formatDateTimeIST("2026-11-01T20:00:00Z")).toMatch(/2 Nov 2026.*1:30.*am IST/i);
    expect(todayIST(new Date("2026-11-01T20:00:00Z"))).toBe("2026-11-02");
  });
  it("does not shift calendar dates", () => {
    expect(formatDateIST("2027-08-31")).toBe("31 Aug 2027");
    expect(formatExpiry("2027-08-31")).toBe("Aug 2027");
  });
  it("formats in Hindi", () => {
    expect(formatDateIST("2027-08-31", "hi")).toMatch(/2027/);
  });
});

describe("stockFreshness", () => {
  const now = new Date("2026-11-20T06:00:00Z");
  it("is 'never' with no publication", () => {
    expect(stockFreshness(null, 7, now).status).toBe("never");
  });
  it("is current within the interval", () => {
    expect(stockFreshness("2026-11-17T06:00:00Z", 7, now)).toMatchObject({ status: "current", daysSince: 3 });
  });
  it("is due on the last day", () => {
    expect(stockFreshness("2026-11-13T12:00:00Z", 7, now).status).toBe("due");
  });
  it("is overdue after the interval", () => {
    expect(stockFreshness("2026-11-12T06:00:00Z", 7, now)).toMatchObject({ status: "overdue", daysSince: 8 });
  });
  it("respects a custom interval", () => {
    expect(stockFreshness("2026-11-12T06:00:00Z", 14, now).status).toBe("current");
  });
});

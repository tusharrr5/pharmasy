import { describe, expect, it } from "vitest";
import { expiryStatus, formatDateIST, formatDateTimeIST, formatExpiry, stockFreshness, todayIST } from "@/lib/dates";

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

describe("expiryStatus (separate from stock availability)", () => {
  // 20:00 UTC on 1 Nov is already 2 Nov in IST.
  const now = new Date("2026-11-01T20:00:00Z");
  it("uses the IST calendar day", () => {
    expect(expiryStatus("2026-11-01", 60, now)).toBe("expired");
    expect(expiryStatus("2026-11-02", 60, now)).toBe("near");
  });
  it("applies the near-expiry threshold inclusively", () => {
    expect(expiryStatus("2027-01-01", 60, now)).toBe("near"); // 2 Nov + 60 days = 1 Jan
    expect(expiryStatus("2027-01-02", 60, now)).toBe("valid");
    expect(expiryStatus("2026-11-30", 0, now)).toBe("valid");
  });
  it("month-only expiries are stored as month end and are not shifted", () => {
    expect(expiryStatus("2026-11-30", 60, new Date("2026-11-30T12:00:00Z"))).toBe("near");
    expect(expiryStatus("2026-10-31", 60, now)).toBe("expired");
  });
  it("never invents a status when no expiry is published", () => {
    expect(expiryStatus(null, 60, now)).toBe("none");
    expect(expiryStatus("", 60, now)).toBe("none");
    expect(expiryStatus("08/2027", 60, now)).toBe("none");
  });
});

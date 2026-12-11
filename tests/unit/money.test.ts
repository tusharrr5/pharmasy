import { describe, expect, it } from "vitest";
import { formatPaise, paiseToDecimalString, parseRupeesToPaise, sumPaise } from "@/lib/money";

describe("parseRupeesToPaise", () => {
  it.each([
    ["12", 1200],
    ["12.5", 1250],
    ["12.50", 1250],
    ["0.1", 10],
    [".05", 5],
    ["1,23,456.78", 12345678],
    ["₹ 99.99", 9999],
    ["Rs. 7", 700],
    ["INR 1000", 100000],
    ["1.2E+2", 12000],
  ])("parses %s -> %i paise", (input, paise) => {
    const r = parseRupeesToPaise(input);
    expect(r).toMatchObject({ ok: true, paise });
  });

  it("avoids floating point error that 0.1 + 0.2 would cause", () => {
    const a = parseRupeesToPaise("0.1");
    const b = parseRupeesToPaise("0.2");
    expect(a.ok && b.ok && sumPaise([a.paise, b.paise])).toBe(30);
    expect(formatPaise(30)).toBe("₹0.30");
  });

  it("rounds half-up beyond two decimals and reports rounding", () => {
    expect(parseRupeesToPaise("10.005")).toEqual({ ok: true, paise: 1001, rounded: true });
    expect(parseRupeesToPaise("10.004")).toEqual({ ok: true, paise: 1000, rounded: true });
    expect(parseRupeesToPaise("10.000")).toEqual({ ok: true, paise: 1000, rounded: false });
  });

  it("handles spreadsheet float noise exactly", () => {
    expect(parseRupeesToPaise("12.300000000000001")).toMatchObject({ ok: true, paise: 1230 });
    expect(parseRupeesToPaise("12.299999999999999")).toMatchObject({ ok: true, paise: 1230 });
  });

  it("treats blank as missing, never zero", () => {
    expect(parseRupeesToPaise("")).toEqual({ ok: true, paise: null, rounded: false });
    expect(parseRupeesToPaise(undefined)).toEqual({ ok: true, paise: null, rounded: false });
  });

  it.each(["-5", "abc", "12.3.4", "1e400", "9999999999999"])("rejects %s", (input) => {
    expect(parseRupeesToPaise(input).ok).toBe(false);
  });
});

describe("formatPaise", () => {
  it("uses Indian grouping and integer maths", () => {
    expect(formatPaise(12345678)).toBe("₹1,23,456.78");
    expect(formatPaise(5)).toBe("₹0.05");
    expect(formatPaise(100_000_000_000)).toBe("₹1,00,00,00,000.00");
    expect(formatPaise(null)).toBe("");
    expect(formatPaise(1250, { symbol: false })).toBe("12.50");
  });
  it("rejects non-integers", () => {
    expect(() => formatPaise(12.5)).toThrow();
  });
  it("produces plain decimals for CSV", () => {
    expect(paiseToDecimalString(1205)).toBe("12.05");
    expect(paiseToDecimalString(null)).toBe("");
  });
});

import { describe, expect, it } from "vitest";
import { groupHours } from "@/components/site/hours";
import { en } from "@/lib/i18n/en";

const day = (d: number, open = "09:00", close = "21:30", closed = false) => ({ day: d, open, close, closed });

describe("business hours grouping", () => {
  it("groups Monday–Saturday only when identical and keeps Sunday separate", () => {
    const g = groupHours([day(0, "10:00", "14:00"), ...[1, 2, 3, 4, 5, 6].map((d) => day(d))], en);
    expect(g.map((x) => [x.from, x.to, x.text])).toEqual([
      [1, 6, "09:00 – 21:30"],
      [0, 0, "10:00 – 14:00"],
    ]);
  });

  it("keeps an exception in the middle of the week", () => {
    const g = groupHours([1, 2, 4, 5].map((d) => day(d)).concat(day(3, "09:00", "13:00")), en);
    expect(g.map((x) => [x.from, x.to])).toEqual([[1, 2], [3, 3], [4, 5]]);
  });

  it("does not bridge a day that was not published", () => {
    const g = groupHours([day(1), day(3)], en);
    expect(g.map((x) => [x.from, x.to])).toEqual([[1, 1], [3, 3]]);
  });

  it("shows closed days as closed", () => {
    expect(groupHours([day(0, "", "", true)], en)[0]!.text).toBe("Closed");
  });
});

import { describe, expect, it } from "vitest";
import { en } from "@/lib/i18n/en";
import { hi } from "@/lib/i18n/hi";
import { fmt } from "@/lib/i18n/format";

function keys(obj: unknown, prefix = ""): string[] {
  if (typeof obj !== "object" || obj === null || Array.isArray(obj)) return [prefix];
  return Object.entries(obj).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k));
}
function leaves(obj: unknown): Array<[string, string]> {
  if (typeof obj === "string") return [["", obj]];
  if (Array.isArray(obj)) return obj.map((v, i) => [String(i), String(v)]);
  if (typeof obj !== "object" || obj === null) return [];
  return Object.entries(obj).flatMap(([k, v]) => leaves(v).map(([kk, vv]) => [kk ? `${k}.${kk}` : k, vv] as [string, string]));
}

describe("translations", () => {
  it("Hindi has exactly the same keys as English", () => {
    expect(keys(hi).sort()).toEqual(keys(en).sort());
  });
  it("Hindi strings are not left empty and keep placeholders", () => {
    const enMap = new Map(leaves(en));
    for (const [k, v] of leaves(hi)) {
      expect(v.trim().length, k).toBeGreaterThan(0);
      const placeholders = (enMap.get(k) ?? "").match(/\{\w+\}/g) ?? [];
      for (const p of placeholders) expect(v, `${k} must contain ${p}`).toContain(p);
    }
  });
  it("Hindi page text is actually in Devanagari", () => {
    expect(hi.nav.stock).toMatch(/[ऀ-ॿ]/);
    expect(hi.home.viewStock).toMatch(/[ऀ-ॿ]/);
  });
  it("uses the exact required poster text", () => {
    expect(en.qrPoster.scanEn).toBe("Scan to view pharmacy information, pharmacist details, medicine stock and applicable prices.");
    expect(en.qrPoster.scanHi).toBe("फार्मेसी की जानकारी, फार्मासिस्ट का विवरण, दवाओं का स्टॉक और लागू मूल्य देखने के लिए स्कैन करें।");
  });
  it("formats placeholders", () => {
    expect(fmt("Page {page} of {pages}", { page: 2, pages: 5 })).toBe("Page 2 of 5");
    expect(fmt("{missing}", {})).toBe("{missing}");
  });
});

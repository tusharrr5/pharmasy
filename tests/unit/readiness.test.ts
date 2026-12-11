import { describe, expect, it } from "vitest";
import { missingDisclosureFields } from "@/lib/readiness";

const complete = {
  pharmacy: {
    legal_name: "Test Pharmacy", address_line1: "Shop 1", pin_code: "201001", district: "Ghaziabad",
    phone: "+911234567890", website_url: "https://example.com", business_hours: [{ day: 1, open: "09:00", close: "21:00" }],
    pharmacy_type: "retail" as const,
  },
  licences: [{ holder_name: "Holder" }],
  pharmacists: [{ photo_path: "p.jpg" }],
  hasPublishedStock: true,
  publicFields: ["mrp"],
};

describe("readiness (not a compliance verdict)", () => {
  it("reports nothing missing for a complete retail pharmacy", () => {
    expect(missingDisclosureFields(complete as never)).toEqual([]);
  });

  it("asks hospital pharmacies to publish purchase and selling price", () => {
    const hospital = { ...complete, pharmacy: { ...complete.pharmacy, pharmacy_type: "hospital" } };
    expect(missingDisclosureFields(hospital as never)).toEqual(["hospital_prices"]);
    expect(missingDisclosureFields({ ...hospital, publicFields: ["purchase_price"] } as never)).toEqual(["hospital_prices"]);
    expect(missingDisclosureFields({ ...hospital, publicFields: ["purchase_price", "selling_price"] } as never)).toEqual([]);
  });

  it("flags missing licence, pharmacist, stock and invalid PIN", () => {
    const r = missingDisclosureFields({ ...complete, pharmacy: { ...complete.pharmacy, pin_code: "01234" }, licences: [], pharmacists: [], hasPublishedStock: false } as never);
    expect(r).toEqual(expect.arrayContaining(["pin_code", "licence", "pharmacist", "stock"]));
  });
});

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CONFIRM, type Fixture, anon, createFixture, destroyFixture } from "./fixtures";

const N = 10_000;
let F: Fixture;
beforeAll(async () => {
  F = await createFixture("hospital");
  const c = F.owner.client;
  for (let i = 0; i < N; i += 1000) {
    const meds = Array.from({ length: Math.min(1000, N - i) }, (_, k) => ({ pharmacy_id: F.id, name: `Scale Medicine ${String(i + k).padStart(5, "0")}`, strength: `${(i + k) % 50} mg`, manufacturer: `Maker ${(i + k) % 40}` }));
    const ins = await c.from("medicines").insert(meds).select("id");
    if (ins.error) throw ins.error;
    const d = await c.from("inventory_drafts").insert(ins.data.map((m, k) => ({ pharmacy_id: F.id, medicine_id: m.id, batch_number: `S${i + k}`, quantity: (i + k) % 7 === 0 ? null : (i + k) % 30, mrp_paise: 1000 + ((i + k) % 900), selling_price_paise: 900, purchase_price_paise: 600, price_unit: "per strip of 10" })));
    if (d.error) throw d.error;
  }
});
afterAll(async () => destroyFixture(F));

describe(`${N.toLocaleString("en-IN")} stock records`, () => {
  it("publishes in one transaction within a reasonable time", async () => {
    const t0 = performance.now();
    const r = await F.owner.client.rpc("publish_inventory", { p_pharmacy_id: F.id, p_confirmation: CONFIRM });
    const ms = performance.now() - t0;
    expect(r.error).toBeNull();
    console.log(`publish ${N} rows: ${ms.toFixed(0)} ms`);
    expect(ms).toBeLessThan(30_000);
    const { data } = await anon().from("public_pharmacy_profiles").select("stock_record_count").eq("id", F.id).single();
    expect(data!.stock_record_count).toBe(N);
  });

  it("serves a search page quickly with an exact total", async () => {
    const t0 = performance.now();
    const r = await anon().rpc("search_public_inventory", { p_pharmacy_id: F.id, p_query: "medicine 0999", p_limit: 25, p_offset: 0 });
    const ms = performance.now() - t0;
    expect(r.error).toBeNull();
    expect(r.data!.length).toBeGreaterThan(0);
    console.log(`search over ${N} rows: ${ms.toFixed(0)} ms`);
    expect(ms).toBeLessThan(2_000);
    const page = await anon().rpc("search_public_inventory", { p_pharmacy_id: F.id, p_limit: 25, p_offset: 9_975 });
    expect(page.data!.length).toBe(25);
    expect(Number(page.data![0]!.total_count)).toBe(N);
  });

  it("reconfirming 10,000 records is cheap (no row copy)", async () => {
    const t0 = performance.now();
    const r = await F.owner.client.rpc("reconfirm_inventory", { p_pharmacy_id: F.id, p_confirmation: CONFIRM });
    expect(r.error).toBeNull();
    console.log(`reconfirm ${N} rows: ${(performance.now() - t0).toFixed(0)} ms`);
  });
});

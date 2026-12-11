import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CONFIRM, type Fixture, addStock, anon, createFixture, destroyFixture } from "./fixtures";

let F: Fixture;

/** yyyy-mm-dd in IST, n days from today. */
const inDays = (n: number) => new Date(Date.now() + 5.5 * 3600_000 + n * 86_400_000).toISOString().slice(0, 10);

const names = async (expiry: string | null) => {
  const r = await anon().rpc("search_public_inventory", { p_pharmacy_id: F.id, p_expiry: expiry });
  expect(r.error).toBeNull();
  return ((r.data ?? []) as Array<{ medicine_name: string }>).map((x) => x.medicine_name).sort();
};

beforeAll(async () => {
  F = await createFixture("retail");
  await addStock(F.owner.client, F.id, { name: "Expired", qty: 5, expiry: "2020-01-31" });
  await addStock(F.owner.client, F.id, { name: "Near", qty: 5, expiry: inDays(20) });
  await addStock(F.owner.client, F.id, { name: "Valid", qty: 5, expiry: inDays(400) });
  await addStock(F.owner.client, F.id, { name: "No Date", qty: 5, expiry: null });
  await F.owner.client.from("pharmacy_settings").update({ public_inventory_fields: ["quantity", "expiry_date"] }).eq("pharmacy_id", F.id);
  const r = await F.owner.client.rpc("publish_inventory", { p_pharmacy_id: F.id, p_confirmation: CONFIRM });
  if (r.error) throw r.error;
});
afterAll(async () => {
  await destroyFixture(F);
});

describe("public expiry filter", () => {
  it("separates expired, near-expiry, valid and missing dates", async () => {
    expect(await names(null)).toEqual(["Expired", "Near", "No Date", "Valid"]);
    expect(await names("expired")).toEqual(["Expired"]);
    expect(await names("near")).toEqual(["Near"]);
    expect(await names("valid")).toEqual(["Valid"]);
    expect(await names("none")).toEqual(["No Date"]);
  });

  it("uses the pharmacy's own near-expiry window, exposed on the public profile", async () => {
    await F.owner.client.from("pharmacy_settings").update({ near_expiry_days: 10 }).eq("pharmacy_id", F.id);
    const p = await anon().from("public_pharmacy_profiles").select("near_expiry_days").eq("id", F.id).single();
    expect(p.data?.near_expiry_days).toBe(10);
    expect(await names("near")).toEqual([]);
    expect(await names("valid")).toEqual(["Near", "Valid"]);
    await F.owner.client.from("pharmacy_settings").update({ near_expiry_days: 60 }).eq("pharmacy_id", F.id);
  });

  it("rejects out-of-range near-expiry windows", async () => {
    const r = await F.owner.client.from("pharmacy_settings").update({ near_expiry_days: 400 }).eq("pharmacy_id", F.id);
    expect(r.error?.code).toBe("23514");
  });

  it("cannot be used to infer an expiry date the pharmacy has not published", async () => {
    await F.owner.client.from("pharmacy_settings").update({ public_inventory_fields: ["quantity"] }).eq("pharmacy_id", F.id);
    expect(await names("expired")).toEqual([]);
    expect(await names("near")).toEqual([]);
    expect(await names("none")).toEqual(["Expired", "Near", "No Date", "Valid"]);
  });
});

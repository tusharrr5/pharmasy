import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CONFIRM, type Fixture, addStock, anon, createFixture, destroyFixture, service, superuser } from "./fixtures";

let F: Fixture;
let H: Fixture;

beforeAll(async () => {
  [F, H] = await Promise.all([createFixture("retail"), createFixture("hospital")]);
});
afterAll(async () => {
  await Promise.all([destroyFixture(F), destroyFixture(H)]);
});

const profile = async (id: string) =>
  (await anon().from("public_pharmacy_profiles").select("stock_last_confirmed_at, stock_data_published_at, stock_last_confirmation_kind, stock_record_count").eq("id", id).single()).data!;
const publicNames = async (id: string) =>
  ((await anon().from("public_inventory").select("medicine_name").eq("pharmacy_id", id).order("medicine_name")).data ?? []).map((r) => r.medicine_name as string);

describe("weekly publication workflow", () => {
  it("refuses to publish without a confirmation or with an empty draft", async () => {
    const empty = await F.owner.client.rpc("publish_inventory", { p_pharmacy_id: F.id, p_confirmation: CONFIRM });
    expect(empty.error?.message).toMatch(/empty/);
    await addStock(F.owner.client, F.id, { name: "Amlodipine", strength: "5 mg", qty: 30, mrp: 2600 });
    const noConfirm = await F.owner.client.rpc("publish_inventory", { p_pharmacy_id: F.id, p_confirmation: "ok" });
    expect(noConfirm.error?.message).toMatch(/confirmation/);
    expect((await profile(F.id)).stock_last_confirmed_at).toBeNull();
  });

  it("publishes atomically and exposes the real publication timestamp", async () => {
    const before = Date.now();
    const r = await F.owner.client.rpc("publish_inventory", { p_pharmacy_id: F.id, p_confirmation: CONFIRM, p_notes: "week 1" });
    expect(r.error).toBeNull();
    const p = await profile(F.id);
    expect(p.stock_last_confirmation_kind).toBe("publication");
    expect(p.stock_record_count).toBe(1);
    expect(new Date(p.stock_data_published_at).getTime()).toBeGreaterThanOrEqual(before - 5000);
    expect(await publicNames(F.id)).toEqual(["Amlodipine"]);
  });

  it("does not refresh the public timestamp when the site is merely read", async () => {
    const a = await profile(F.id);
    await anon().rpc("search_public_inventory", { p_pharmacy_id: F.id });
    await anon().from("public_inventory").select("*").eq("pharmacy_id", F.id);
    const b = await profile(F.id);
    expect(b.stock_last_confirmed_at).toBe(a.stock_last_confirmed_at);
  });

  it("reconfirmation keeps the data timestamp but records a new review timestamp", async () => {
    const a = await profile(F.id);
    await new Promise((r) => setTimeout(r, 1100));
    const r = await F.manager.client.rpc("reconfirm_inventory", { p_pharmacy_id: F.id, p_confirmation: CONFIRM });
    expect(r.error).toBeNull();
    const b = await profile(F.id);
    expect(b.stock_last_confirmation_kind).toBe("reconfirmation");
    expect(b.stock_data_published_at).toBe(a.stock_data_published_at);
    expect(new Date(b.stock_last_confirmed_at).getTime()).toBeGreaterThan(new Date(a.stock_last_confirmed_at).getTime());
  });

  it("reconfirmation is blocked while the draft has unpublished changes", async () => {
    await addStock(F.owner.client, F.id, { name: "Telmisartan", strength: "40 mg", qty: 12, mrp: 7200 });
    const r = await F.owner.client.rpc("reconfirm_inventory", { p_pharmacy_id: F.id, p_confirmation: CONFIRM });
    expect(r.error?.message).toMatch(/unpublished changes/);
    expect(await publicNames(F.id)).toEqual(["Amlodipine"]);
  });

  it("a failed publication leaves the live list untouched (rollback)", async () => {
    const before = await profile(F.id);
    const { count: snapsBefore } = await service().from("inventory_snapshots").select("id", { count: "exact", head: true }).eq("pharmacy_id", F.id);
    const db = superuser();
    await db.connect();
    try {
      // Inject a failure part-way through the copy into published_inventory.
      await db.query(`create or replace function public.__fail_publish() returns trigger language plpgsql as $$
        begin if new.medicine_name = 'Telmisartan' then raise exception 'injected failure'; end if; return new; end $$;`);
      await db.query(`create trigger __fail_publish before insert on public.published_inventory for each row execute function public.__fail_publish()`);
      const r = await F.owner.client.rpc("publish_inventory", { p_pharmacy_id: F.id, p_confirmation: CONFIRM });
      expect(r.error?.message).toMatch(/injected failure/);
    } finally {
      await db.query(`drop trigger if exists __fail_publish on public.published_inventory`);
      await db.query(`drop function if exists public.__fail_publish()`);
      await db.end();
    }
    const after = await profile(F.id);
    expect(after).toEqual(before);
    expect(await publicNames(F.id)).toEqual(["Amlodipine"]);
    const { count: snapsAfter } = await service().from("inventory_snapshots").select("id", { count: "exact", head: true }).eq("pharmacy_id", F.id);
    expect(snapsAfter).toBe(snapsBefore);
    // Retrying after the fault is fixed succeeds.
    const retry = await F.owner.client.rpc("publish_inventory", { p_pharmacy_id: F.id, p_confirmation: CONFIRM });
    expect(retry.error).toBeNull();
    expect(await publicNames(F.id)).toEqual(["Amlodipine", "Telmisartan"]);
  });

  it("previous snapshots are preserved and the owner can restore one", async () => {
    const { data: snaps } = await F.owner.client
      .from("inventory_snapshots")
      .select("id, kind, record_count, published_at")
      .eq("pharmacy_id", F.id)
      .eq("kind", "publication")
      .order("published_at");
    expect(snaps!.length).toBe(2);
    const first = snaps![0]!;
    const byManager = await F.manager.client.rpc("restore_inventory_snapshot", { p_pharmacy_id: F.id, p_snapshot_id: first.id, p_confirmation: CONFIRM });
    expect(byManager.error?.message).toMatch(/not authorised/);
    const r = await F.owner.client.rpc("restore_inventory_snapshot", { p_pharmacy_id: F.id, p_snapshot_id: first.id, p_confirmation: CONFIRM });
    expect(r.error).toBeNull();
    expect(await publicNames(F.id)).toEqual(["Amlodipine"]);
    expect((await profile(F.id)).stock_last_confirmation_kind).toBe("restore");
  });

  it("writes an audit trail of who published, counts and snapshots", async () => {
    const { data } = await F.owner.client
      .from("audit_logs")
      .select("action, actor_id, summary, old_data, new_data")
      .eq("pharmacy_id", F.id)
      .in("action", ["inventory.publish", "inventory.reconfirm", "inventory.restore"])
      .order("created_at");
    expect(data!.map((d) => d.action)).toEqual(["inventory.publish", "inventory.reconfirm", "inventory.publish", "inventory.restore"]);
    const second = data![2]!;
    expect(second.actor_id).toBe(F.owner.userId);
    expect(second.summary).toMatch(/Published 2 stock records \(1 added, 0 removed, 0 changed\)/);
    expect(second.old_data).toHaveProperty("snapshot_id");
    expect((second.new_data as { confirmation: string }).confirmation).toBe(CONFIRM);
  });
});

describe("hospital prices and monetary precision", () => {
  it("stores and exposes prices exactly in paise, never inventing missing prices", async () => {
    await H.owner.client.from("pharmacy_settings").update({ public_inventory_fields: ["mrp", "selling_price", "purchase_price"] }).eq("pharmacy_id", H.id);
    await addStock(H.owner.client, H.id, { name: "Exact Price", qty: 1, mrp: 99_999_999_99, selling: 1, purchase: 333, unit: "per vial" });
    await addStock(H.owner.client, H.id, { name: "No Purchase Price", qty: 1, mrp: 1050, selling: 1000, purchase: null, unit: "per strip of 10" });
    const r = await H.owner.client.rpc("publish_inventory", { p_pharmacy_id: H.id, p_confirmation: CONFIRM });
    expect(r.error).toBeNull();
    const { data } = await anon().from("public_inventory").select("medicine_name, mrp_paise, selling_price_paise, purchase_price_paise, price_unit").eq("pharmacy_id", H.id).order("medicine_name");
    expect(data).toEqual([
      { medicine_name: "Exact Price", mrp_paise: 99_999_999_99, selling_price_paise: 1, purchase_price_paise: 333, price_unit: "per vial" },
      { medicine_name: "No Purchase Price", mrp_paise: 1050, selling_price_paise: 1000, purchase_price_paise: null, price_unit: "per strip of 10" },
    ]);
  });

  it("rejects negative and absurd prices at the database layer", async () => {
    const med = await H.owner.client.from("medicines").insert({ pharmacy_id: H.id, name: "Bad Price" }).select("id").single();
    const neg = await H.owner.client.from("inventory_drafts").insert({ pharmacy_id: H.id, medicine_id: med.data!.id, mrp_paise: -1 });
    expect(neg.error?.code).toBe("23514");
    const huge = await H.owner.client.from("inventory_drafts").insert({ pharmacy_id: H.id, medicine_id: med.data!.id, mrp_paise: 100_000_000_001 });
    expect(huge.error?.code).toBe("23514");
  });

  it("missing quantity is published as 'unknown', never as zero; expired stock is never 'available'", async () => {
    await addStock(H.owner.client, H.id, { name: "Unknown Qty", qty: null, batch: "U1" });
    await addStock(H.owner.client, H.id, { name: "Expired Batch", qty: 50, batch: "E1", expiry: "2020-01-31" });
    await H.owner.client.from("pharmacy_settings").update({ public_inventory_fields: ["quantity", "expiry_date"] }).eq("pharmacy_id", H.id);
    await H.owner.client.rpc("publish_inventory", { p_pharmacy_id: H.id, p_confirmation: CONFIRM });
    const { data } = await anon().from("public_inventory").select("medicine_name, quantity, availability").eq("pharmacy_id", H.id).in("medicine_name", ["Unknown Qty", "Expired Batch"]).order("medicine_name");
    expect(data).toEqual([
      { medicine_name: "Expired Batch", quantity: 50, availability: "expired" },
      { medicine_name: "Unknown Qty", quantity: null, availability: "unknown" },
    ]);
    const avail = await anon().rpc("search_public_inventory", { p_pharmacy_id: H.id, p_availability: "available" });
    expect((avail.data ?? []).map((r: { medicine_name: string }) => r.medicine_name)).not.toContain("Expired Batch");
  });
});

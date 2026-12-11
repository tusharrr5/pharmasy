import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CONFIRM, type Fixture, addStock, anon, createFixture, destroyFixture, service } from "./fixtures";

let A: Fixture;
let B: Fixture;
let hidden: Fixture;

beforeAll(async () => {
  [A, B, hidden] = await Promise.all([createFixture("retail"), createFixture("hospital"), createFixture("retail", false)]);
  await addStock(A.owner.client, A.id, { name: "Paracetamol", strength: "500 mg", qty: 20, mrp: 2200, purchase: 1400, selling: 2000 });
  const p = await A.owner.client.rpc("publish_inventory", { p_pharmacy_id: A.id, p_confirmation: CONFIRM });
  expect(p.error).toBeNull();
  await addStock(hidden.owner.client, hidden.id, { name: "Hidden Med", qty: 5 });
  await hidden.owner.client.rpc("publish_inventory", { p_pharmacy_id: hidden.id, p_confirmation: CONFIRM });
});

afterAll(async () => {
  await Promise.all([destroyFixture(A), destroyFixture(B), destroyFixture(hidden)]);
});

const BASE_TABLES = [
  "pharmacies", "pharmacy_users", "pharmacy_settings", "reminder_settings", "pharmacy_licences", "pharmacists",
  "uploaded_documents", "medicines", "inventory_drafts", "inventory_snapshots", "published_inventory", "price_records",
  "import_jobs", "import_job_rows", "audit_logs", "pharmacy_domains",
];

describe("anonymous (public) access", () => {
  it.each(BASE_TABLES)("cannot read base table %s", async (table) => {
    const { data, error } = await anon().from(table).select("*").limit(1);
    expect(error?.code ?? null).toBe("42501");
    expect(data).toBeNull();
  });

  it("cannot write to any base table", async () => {
    const r = await anon().from("medicines").insert({ pharmacy_id: A.id, name: "Injected" });
    expect(r.error?.code).toBe("42501");
    const u = await anon().from("pharmacies").update({ legal_name: "Hacked" }).eq("id", A.id);
    expect(u.error?.code).toBe("42501");
  });

  it("cannot call admin functions", async () => {
    for (const [fn, args] of [
      ["publish_inventory", { p_pharmacy_id: A.id, p_confirmation: CONFIRM }],
      ["reconfirm_inventory", { p_pharmacy_id: A.id, p_confirmation: CONFIRM }],
      ["admin_dashboard_stats", { p_pharmacy_id: A.id }],
      ["inventory_publish_preview", { p_pharmacy_id: A.id }],
    ] as const) {
      const r = await anon().rpc(fn, args);
      expect(r.error, fn).not.toBeNull();
    }
  });

  it("sees published pharmacies only, through the curated views", async () => {
    const pub = await anon().from("public_pharmacy_profiles").select("id").in("id", [A.id, hidden.id]);
    expect(pub.error).toBeNull();
    expect(pub.data!.map((r) => r.id)).toEqual([A.id]);
    const inv = await anon().from("public_inventory").select("*").eq("pharmacy_id", hidden.id);
    expect(inv.data).toEqual([]);
  });

  it("never receives private fields that the pharmacy has not chosen to disclose", async () => {
    const { data } = await anon().from("public_inventory").select("*").eq("pharmacy_id", A.id);
    expect(data).toHaveLength(1);
    const row = data![0]!;
    expect(row.mrp_paise).toBe(2200); // disclosed by default
    expect(row.purchase_price_paise).toBeNull(); // retail default: not disclosed
    expect(row.selling_price_paise).toBeNull();
    expect(row).not.toHaveProperty("search_text");
    expect(row).not.toHaveProperty("draft_id");
  });

  it("search RPC does not leak undisclosed fields through matching", async () => {
    // Batch number is not disclosed; searching for it must not reveal which rows contain it.
    const r = await anon().rpc("search_public_inventory", { p_pharmacy_id: A.id, p_query: "B1" });
    expect(r.error).toBeNull();
    for (const row of r.data ?? []) expect(row.batch_number).toBeNull();
  });

  it("does not see unpublished draft changes", async () => {
    await addStock(A.owner.client, A.id, { name: "Draft Only Medicine", qty: 3 });
    const { data } = await anon().from("public_inventory").select("medicine_name").eq("pharmacy_id", A.id);
    expect(data!.map((r) => r.medicine_name)).not.toContain("Draft Only Medicine");
  });

  it("cannot list or read private documents in storage", async () => {
    const path = `${A.id}/licence/private-test.pdf`;
    const up = await A.owner.client.storage.from("documents").upload(path, new Blob(["%PDF-1.4 test"], { type: "application/pdf" }));
    expect(up.error).toBeNull();
    const dl = await anon().storage.from("documents").download(path);
    expect(dl.data).toBeNull();
    const signed = await anon().storage.from("documents").createSignedUrl(path, 60);
    expect(signed.data).toBeNull();
  });
});

describe("cross-pharmacy isolation", () => {
  it("a member of A cannot read B's data", async () => {
    await addStock(B.owner.client, B.id, { name: "B secret", qty: 1, purchase: 100, selling: 150 });
    for (const table of ["medicines", "inventory_drafts", "pharmacy_settings", "audit_logs", "pharmacy_users"]) {
      const { data, error } = await A.owner.client.from(table).select("*").eq("pharmacy_id", B.id);
      expect(error, table).toBeNull();
      expect(data, table).toEqual([]);
    }
    const ph = await A.owner.client.from("pharmacies").select("id").eq("id", B.id);
    expect(ph.data).toEqual([]);
  });

  it("a member of A cannot write into B", async () => {
    const ins = await A.owner.client.from("medicines").insert({ pharmacy_id: B.id, name: "Planted" });
    expect(ins.error?.code).toBe("42501");
    const lic = await A.owner.client.from("pharmacy_licences").insert({ pharmacy_id: B.id, licence_number: "X-1", holder_name: "Mallory" });
    expect(lic.error?.code).toBe("42501");
    const upd = await A.owner.client.from("pharmacies").update({ legal_name: "Hijacked" }).eq("id", B.id).select("id");
    expect(upd.data ?? []).toEqual([]);
    const check = await service().from("pharmacies").select("legal_name").eq("id", B.id).single();
    expect(check.data!.legal_name).not.toBe("Hijacked");
  });

  it("a member of A cannot publish or read stats for B", async () => {
    const r = await A.owner.client.rpc("publish_inventory", { p_pharmacy_id: B.id, p_confirmation: CONFIRM });
    expect(r.error?.message).toMatch(/not authorised/);
    const s = await A.owner.client.rpc("admin_dashboard_stats", { p_pharmacy_id: B.id });
    expect(s.error?.message).toMatch(/not authorised/);
  });

  it("rows cannot be moved to another pharmacy", async () => {
    const { data } = await A.owner.client.from("medicines").select("id").eq("pharmacy_id", A.id).limit(1).single();
    const r = await A.owner.client.from("medicines").update({ pharmacy_id: B.id } as never).eq("id", data!.id);
    expect(r.error).not.toBeNull();
  });

  it("a member of A cannot upload into B's storage folders", async () => {
    const r = await A.owner.client.storage.from("public-assets").upload(`${B.id}/logo/x.png`, new Blob(["x"], { type: "image/png" }));
    expect(r.error).not.toBeNull();
    const d = await A.owner.client.storage.from("documents").upload(`${B.id}/licence/x.pdf`, new Blob(["%PDF-"], { type: "application/pdf" }));
    expect(d.error).not.toBeNull();
  });
});

describe("roles inside one pharmacy", () => {
  it("staff can edit the draft but cannot publish, edit licences or read the audit log", async () => {
    await addStock(A.staff.client, A.id, { name: "Staff Added", qty: 4 });
    const p = await A.staff.client.rpc("publish_inventory", { p_pharmacy_id: A.id, p_confirmation: CONFIRM });
    expect(p.error?.message).toMatch(/not authorised/);
    const lic = await A.staff.client.from("pharmacy_licences").insert({ pharmacy_id: A.id, licence_number: "S-1", holder_name: "Staff" });
    expect(lic.error?.code).toBe("42501");
    const logs = await A.staff.client.from("audit_logs").select("id").eq("pharmacy_id", A.id);
    expect(logs.data).toEqual([]);
    const settings = await A.staff.client.from("pharmacy_settings").update({ low_stock_threshold: 1 }).eq("pharmacy_id", A.id).select("id");
    expect(settings.data ?? []).toEqual([]);
  });

  it("only the owner can make a document public, and only once redacted", async () => {
    const path = `${A.id}/licence/role-test.pdf`;
    await A.manager.client.storage.from("documents").upload(path, new Blob(["%PDF-1.4"], { type: "application/pdf" }));
    const ins = await A.manager.client
      .from("uploaded_documents")
      .insert({ pharmacy_id: A.id, kind: "licence", title: "Licence copy", storage_path: path, mime_type: "application/pdf", size_bytes: 8, is_redacted: true })
      .select("id")
      .single();
    expect(ins.error).toBeNull();
    const docId = ins.data!.id as string;

    const asPublicOnInsert = await A.manager.client
      .from("uploaded_documents")
      .insert({ pharmacy_id: A.id, kind: "other", title: "Sneaky", storage_path: `${A.id}/other/s.pdf`, mime_type: "application/pdf", size_bytes: 8, is_public: true, is_redacted: true, publication_authorized_at: new Date().toISOString() });
    expect(asPublicOnInsert.error).not.toBeNull();

    const byManager = await A.manager.client
      .from("uploaded_documents")
      .update({ is_public: true, publication_authorized_at: new Date().toISOString(), publication_authorized_by: A.manager.userId })
      .eq("id", docId);
    expect(byManager.error).not.toBeNull();

    const notRedacted = await A.owner.client.from("uploaded_documents").update({ is_redacted: false, is_public: true, publication_authorized_at: new Date().toISOString() }).eq("id", docId);
    expect(notRedacted.error).not.toBeNull(); // check constraint: public requires redaction

    const byOwner = await A.owner.client
      .from("uploaded_documents")
      .update({ is_public: true, is_redacted: true, publication_authorized_at: new Date().toISOString(), publication_authorized_by: A.owner.userId })
      .eq("id", docId);
    expect(byOwner.error).toBeNull();

    const visible = await anon().from("public_documents").select("id").eq("id", docId);
    expect(visible.data).toHaveLength(1);
    const dl = await anon().storage.from("documents").createSignedUrl(path, 60);
    expect(dl.error).toBeNull();
  });

  it("memberships cannot be self-granted", async () => {
    const r = await A.staff.client.from("pharmacy_users").insert({ pharmacy_id: B.id, user_id: A.staff.userId, role: "owner", display_name: "x" });
    expect(r.error?.code).toBe("42501");
    const up = await A.staff.client.from("pharmacy_users").update({ role: "owner" } as never).eq("user_id", A.staff.userId);
    expect(up.error).not.toBeNull();
  });

  it("audit log records changes and is append-only for members", async () => {
    await A.owner.client.from("pharmacy_settings").update({ low_stock_threshold: 7 }).eq("pharmacy_id", A.id);
    const logs = await A.owner.client.from("audit_logs").select("id, action, actor_id").eq("pharmacy_id", A.id).eq("action", "pharmacy_settings.update");
    expect(logs.data!.length).toBeGreaterThan(0);
    expect(logs.data![0]!.actor_id).toBe(A.owner.userId);
    const del = await A.owner.client.from("audit_logs").delete().eq("pharmacy_id", A.id).select("id");
    expect(del.error?.code ?? "denied").not.toBeNull();
    const still = await A.owner.client.from("audit_logs").select("id", { count: "exact", head: true }).eq("pharmacy_id", A.id);
    expect(still.count).toBeGreaterThan(0);
  });
});

describe("pharmacy removal", () => {
  it("deleting a pharmacy removes its rows and keeps one operator-level audit record", async () => {
    const tmp = await createFixture("retail");
    await addStock(tmp.owner.client, tmp.id, { name: "Temp", qty: 1 });
    await destroyFixture(tmp);
    const left = await service().from("medicines").select("id").eq("pharmacy_id", tmp.id);
    expect(left.data).toEqual([]);
    const log = await service().from("audit_logs").select("pharmacy_id, action").eq("entity_id", tmp.id).eq("action", "pharmacies.delete");
    expect(log.data).toEqual([{ pharmacy_id: null, action: "pharmacies.delete" }]);
  });
});

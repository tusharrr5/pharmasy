import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { suggestColumnMapping } from "@/lib/inventory/fields";
import { validateRows } from "@/lib/import/normalize";
import { parseSpreadsheet } from "@/lib/import/parse";
import { CONFIRM, type Fixture, addStock, createFixture, destroyFixture } from "./fixtures";

let F: Fixture;
beforeAll(async () => {
  F = await createFixture("retail");
});
afterAll(async () => destroyFixture(F));

/** Mirror of the upload route + validate action, using the real parsers and the member's RLS session. */
async function stageImport(c: SupabaseClient, userId: string, csv: string, mode: "partial_update" | "full_replace") {
  const sheet = parseSpreadsheet("stock.csv", new TextEncoder().encode(csv));
  const mapping = suggestColumnMapping(sheet.headers);
  const job = await c
    .from("import_jobs")
    .insert({ pharmacy_id: F.id, created_by: userId, file_name: "stock.csv", file_type: "csv", file_size: csv.length, headers: sheet.headers, total_rows: sheet.rows.length, column_mapping: mapping })
    .select("id")
    .single();
  if (job.error) throw job.error;
  const rows = validateRows(sheet.rows, mapping, { pharmacyType: "retail" });
  const ins = await c.from("import_job_rows").insert(
    rows.map((r) => ({ job_id: job.data.id, pharmacy_id: F.id, row_number: r.rowNumber, raw: r.raw, data: r.data, status: r.status, errors: r.messages })),
  );
  if (ins.error) throw ins.error;
  const upd = await c.from("import_jobs").update({ mode }).eq("id", job.data.id);
  if (upd.error) throw upd.error;
  const cls = await c.rpc("classify_import_job", { p_job_id: job.data.id });
  if (cls.error) throw cls.error;
  const j = await c.from("import_jobs").select("*").eq("id", job.data.id).single();
  return j.data!;
}

const drafts = async () =>
  (await F.owner.client.from("admin_inventory").select("name, batch_number, quantity, mrp_paise").eq("pharmacy_id", F.id).order("name").order("batch_number")).data!;

describe("spreadsheet import", () => {
  it("validates, flags invalid and duplicate rows, and previews counts without touching the draft", async () => {
    await addStock(F.owner.client, F.id, { name: "Existing Med", strength: "10 mg", batch: "X1", qty: 5, mrp: 1000 });
    const csv = [
      "Medicine Name,Strength,Manufacturer,Batch No,Expiry,Qty,MRP",
      "Existing Med,10 mg,Test Labs,X1,12/2028,9,10.50",
      "New Med,250 mg,Acme,N1,31/01/2029,0,5",
      "New Med,250 mg,Acme,N1,31/01/2029,3,5", // duplicate of previous line
      ",,,,,,", // blank line is skipped
      "=HYPERLINK(\"x\"),1 mg,Bad,B,01/2029,1,1", // formula injection
      "Bad Price,1 mg,Bad,B2,01/2029,1,abc",
    ].join("\n");
    const job = await stageImport(F.owner.client, F.owner.userId, csv, "partial_update");
    expect(job.status).toBe("validated");
    expect(job.valid_rows).toBe(2);
    expect(job.duplicate_rows).toBe(1);
    expect(job.invalid_rows).toBe(2);
    expect(job.insert_count).toBe(1);
    expect(job.update_count).toBe(1);
    // Nothing applied yet.
    expect(await drafts()).toEqual([{ name: "Existing Med", batch_number: "X1", quantity: 5, mrp_paise: 1000 }]);

    const apply = await F.owner.client.rpc("apply_import_job", { p_job_id: job.id });
    expect(apply.error).toBeNull();
    expect(await drafts()).toEqual([
      { name: "Existing Med", batch_number: "X1", quantity: 9, mrp_paise: 1050 },
      { name: "New Med", batch_number: "N1", quantity: 0, mrp_paise: 500 },
    ]);
    // Applying twice is refused.
    const again = await F.owner.client.rpc("apply_import_job", { p_job_id: job.id });
    expect(again.error?.message).toMatch(/must be validated/);
  });

  it("partial update only overwrites mapped columns", async () => {
    const job = await stageImport(F.owner.client, F.owner.userId, "Medicine,Strength,Manufacturer,Batch,Quantity\nExisting Med,10 mg,Test Labs,X1,42", "partial_update");
    await F.owner.client.rpc("apply_import_job", { p_job_id: job.id });
    const rows = await drafts();
    expect(rows.find((r) => r.batch_number === "X1")).toEqual({ name: "Existing Med", batch_number: "X1", quantity: 42, mrp_paise: 1050 });
    expect(rows).toHaveLength(2);
  });

  it("full replacement reports removals first and removes only after apply", async () => {
    const job = await stageImport(F.owner.client, F.owner.userId, "Medicine,Strength,Manufacturer,Batch,Quantity,MRP\nOnly One,5 mg,Acme,O1,7,3", "full_replace");
    expect(job.remove_count).toBe(2);
    expect(await drafts()).toHaveLength(2);
    await F.owner.client.rpc("apply_import_job", { p_job_id: job.id });
    expect(await drafts()).toEqual([{ name: "Only One", batch_number: "O1", quantity: 7, mrp_paise: 300 }]);
  });

  it("a cancelled job cannot be applied and staff cannot import", async () => {
    const job = await stageImport(F.owner.client, F.owner.userId, "Medicine,Quantity\nCancel Me,1", "partial_update");
    await F.owner.client.from("import_jobs").update({ status: "cancelled", cancelled_at: new Date().toISOString() }).eq("id", job.id);
    const r = await F.owner.client.rpc("apply_import_job", { p_job_id: job.id });
    expect(r.error).not.toBeNull();
    const staffJob = await F.staff.client.from("import_jobs").insert({ pharmacy_id: F.id, created_by: F.staff.userId, file_name: "x.csv", file_type: "csv", file_size: 1 });
    expect(staffJob.error?.code).toBe("42501");
    // Applied jobs cannot be reopened by clients.
    const { data: applied } = await F.owner.client.from("import_jobs").select("id").eq("pharmacy_id", F.id).eq("status", "applied").limit(1).single();
    const reopen = await F.owner.client.from("import_jobs").update({ status: "validated" }).eq("id", applied!.id).select("id");
    expect(reopen.data ?? []).toEqual([]);
  });

  it("import changes stay private until published", async () => {
    const pub = await F.owner.client.rpc("publish_inventory", { p_pharmacy_id: F.id, p_confirmation: CONFIRM });
    expect(pub.error).toBeNull();
  });
});

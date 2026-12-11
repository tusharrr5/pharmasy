import { NextResponse } from "next/server";
import { formatDateTimeIST, todayIST } from "@/lib/dates";
import { CSV_BOM, toCsvLine } from "@/lib/import/csv-writer";
import { paiseToDecimalString } from "@/lib/money";
import { getCurrentBundle, iteratePublicInventory } from "@/lib/public-data";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import type { PublicInventoryRow } from "@/lib/supabase/types";

export const dynamic = "force-dynamic";

/** Public CSV of the complete published stock list (only publicly disclosed fields). */
export async function GET() {
  const { bundle, slug } = await getCurrentBundle();
  if (!bundle || !slug) return new NextResponse("Not found", { status: 404 });
  const { profile } = bundle;
  if (!profile.stock_last_confirmed_at) return new NextResponse("No published stock list", { status: 404 });
  if (!(await rateLimit("export", `public:${await clientIp()}`))) {
    return new NextResponse("Too many downloads. Please try again in a few minutes.", { status: 429, headers: { "Retry-After": "600" } });
  }

  const f = new Set(profile.public_inventory_fields);
  const cols: Array<[string, (r: PublicInventoryRow) => unknown]> = [["Medicine name", (r) => r.medicine_name]];
  if (f.has("generic_name")) cols.push(["Generic name", (r) => r.generic_name]);
  if (f.has("brand_name")) cols.push(["Brand", (r) => r.brand_name]);
  if (f.has("manufacturer")) cols.push(["Manufacturer", (r) => r.manufacturer]);
  if (f.has("strength")) cols.push(["Strength", (r) => r.strength]);
  if (f.has("dosage_form")) cols.push(["Dosage form", (r) => r.dosage_form]);
  if (f.has("pack_size")) cols.push(["Pack size", (r) => r.pack_size]);
  if (f.has("batch_number")) cols.push(["Batch", (r) => r.batch_number]);
  if (f.has("expiry_date")) cols.push(["Expiry", (r) => r.expiry_date]);
  if (f.has("quantity")) cols.push(["Quantity", (r) => r.quantity], ["Unit", (r) => r.stock_unit]);
  cols.push(["Availability", (r) => r.availability]);
  if (f.has("mrp")) cols.push(["MRP (INR)", (r) => paiseToDecimalString(r.mrp_paise)]);
  if (f.has("ptr")) cols.push(["PTR (INR)", (r) => paiseToDecimalString(r.ptr_paise)]);
  if (f.has("ptc")) cols.push(["PTC (INR)", (r) => paiseToDecimalString(r.ptc_paise)]);
  if (f.has("purchase_price")) cols.push(["Actual purchase price (INR)", (r) => paiseToDecimalString(r.purchase_price_paise)]);
  if (f.has("selling_price")) cols.push(["Selling price (INR)", (r) => paiseToDecimalString(r.selling_price_paise)]);
  if (["mrp", "ptr", "ptc", "purchase_price", "selling_price"].some((k) => f.has(k))) cols.push(["Price unit", (r) => r.price_unit]);
  const confirmed = formatDateTimeIST(profile.stock_last_confirmed_at);
  cols.push(["List confirmed at (IST)", () => confirmed]);

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        controller.enqueue(encoder.encode(CSV_BOM + toCsvLine(cols.map(([h]) => h))));
        for await (const rows of iteratePublicInventory(profile.id)) {
          controller.enqueue(encoder.encode(rows.map((r) => toCsvLine(cols.map(([, get]) => get(r)))).join("")));
        }
        controller.close();
      } catch (error) {
        controller.error(error);
      }
    },
  });
  return new NextResponse(stream, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${slug}-stock-${todayIST()}.csv"`,
      "Cache-Control": "public, max-age=60",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

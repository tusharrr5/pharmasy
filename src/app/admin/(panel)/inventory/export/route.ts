import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/auth";
import { todayIST } from "@/lib/dates";
import { CSV_BOM, toCsvLine } from "@/lib/import/csv-writer";
import { TEMPLATE_HEADERS } from "@/lib/import/template";
import { paiseToDecimalString } from "@/lib/money";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** Export the complete DRAFT inventory (private fields included) in the import template format. */
export async function GET() {
  const result = await getAdminContext();
  if (!result.ok) return new NextResponse("Unauthorised", { status: 401 });
  const { supabase, pharmacy, user, slug } = result.ctx;
  if (!(await rateLimit("export", `admin:${user.id}`))) return new NextResponse("Too many exports", { status: 429 });

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        controller.enqueue(encoder.encode(CSV_BOM + toCsvLine([...TEMPLATE_HEADERS, "Archived"])));
        const pageSize = 1000;
        for (let from = 0; ; from += pageSize) {
          const { data, error } = await supabase
            .from("admin_inventory")
            .select("*")
            .eq("pharmacy_id", pharmacy.id)
            .order("name")
            .order("id")
            .range(from, from + pageSize - 1);
          if (error) throw new Error(error.message);
          const rows = data ?? [];
          controller.enqueue(
            encoder.encode(
              rows
                .map((r) =>
                  toCsvLine([
                    r.name, r.generic_name, r.brand_name, r.manufacturer, r.strength, r.dosage_form, r.pack_size,
                    r.batch_number, r.expiry_date, r.quantity === null ? "" : String(Number(r.quantity)), r.stock_unit,
                    r.availability === "auto" ? "" : r.availability,
                    paiseToDecimalString(r.mrp_paise), paiseToDecimalString(r.selling_price_paise), paiseToDecimalString(r.purchase_price_paise),
                    paiseToDecimalString(r.ptr_paise), paiseToDecimalString(r.ptc_paise), r.price_unit, r.archived_at ? "yes" : "",
                  ]),
                )
                .join(""),
            ),
          );
          if (rows.length < pageSize) break;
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
      "Content-Disposition": `attachment; filename="${slug}-draft-inventory-${todayIST()}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}

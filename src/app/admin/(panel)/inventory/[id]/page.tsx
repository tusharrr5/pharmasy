import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { MedicineForm } from "@/components/admin/medicine-form";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireAdmin } from "@/lib/auth";
import { formatDateTimeIST } from "@/lib/dates";
import { getDictionary } from "@/lib/i18n";
import { formatPaise } from "@/lib/money";
import { deleteBatch, setMedicineArchived, updateMedicine } from "../actions";

const rupeeString = (p: number | null) => (p === null ? "" : formatPaise(p, { symbol: false }).replace(/,/g, ""));

export default async function EditMedicinePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const ctx = await requireAdmin();
  const { t, locale } = await getDictionary();
  const { data: row } = await ctx.supabase.from("admin_inventory").select("*").eq("id", id).eq("pharmacy_id", ctx.pharmacy.id).maybeSingle();
  if (!row) notFound();
  const manage = ctx.role !== "staff";
  const { data: priceHistory } = manage
    ? await ctx.supabase
        .from("price_records")
        .select("id, recorded_at, mrp_paise, selling_price_paise, purchase_price_paise, price_unit, source")
        .eq("draft_id", id)
        .order("recorded_at", { ascending: false })
        .limit(10)
    : { data: [] };

  return (
    <div className="space-y-4">
      <Link href="/admin/inventory" className="text-sm text-brand underline">← {t.common.back}</Link>
      <h1 className="font-display text-[28px] font-semibold leading-tight text-foreground sm:text-[32px]">{t.admin.inventory.edit}</h1>
      {row.archived_at ? <Alert variant="warning">{t.admin.common.archived}</Alert> : null}
      <Card>
        <CardContent className="pt-5">
          <MedicineForm
            action={updateMedicine}
            draftId={id}
            labels={t.admin.inventory}
            common={{ save: t.common.save, loading: t.common.loading, optional: t.common.optional }}
            hospital={ctx.pharmacy.pharmacy_type === "hospital"}
            defaults={{
              name: row.name ?? "",
              generic_name: row.generic_name ?? "",
              brand_name: row.brand_name ?? "",
              manufacturer: row.manufacturer ?? "",
              strength: row.strength ?? "",
              dosage_form: row.dosage_form ?? "",
              pack_size: row.pack_size ?? "",
              batch_number: row.batch_number ?? "",
              expiry_date: row.expiry_date ?? "",
              quantity: row.quantity === null ? "" : String(Number(row.quantity)),
              stock_unit: row.stock_unit ?? "",
              availability: row.availability ?? "auto",
              mrp: rupeeString(row.mrp_paise),
              selling_price: rupeeString(row.selling_price_paise),
              purchase_price: rupeeString(row.purchase_price_paise),
              ptr: rupeeString(row.ptr_paise),
              ptc: rupeeString(row.ptc_paise),
              price_unit: row.price_unit ?? "",
            }}
          />
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-3">
        <ActionForm action={setMedicineArchived} confirmMessage={row.archived_at ? undefined : t.admin.inventory.archiveConfirm}>
          <input type="hidden" name="medicine_id" value={row.medicine_id} />
          <input type="hidden" name="archive" value={row.archived_at ? "0" : "1"} />
          <SubmitButton variant="outline">{row.archived_at ? t.common.restore : t.common.archive}</SubmitButton>
        </ActionForm>
        <ActionForm action={deleteBatch} confirmMessage={`${t.admin.inventory.deleteBatch}?`}>
          <input type="hidden" name="draft_id" value={id} />
          <SubmitButton variant="danger">{t.admin.inventory.deleteBatch}</SubmitButton>
        </ActionForm>
      </div>

      {(priceHistory ?? []).length > 0 ? (
        <Card>
          <CardHeader><CardTitle>Price history</CardTitle></CardHeader>
          <CardContent>
            <ul className="divide-y divide-border text-sm">
              {(priceHistory ?? []).map((p) => (
                <li key={p.id as string} className="flex flex-wrap justify-between gap-2 py-2">
                  <span className="text-muted-foreground">{formatDateTimeIST(p.recorded_at as string, locale)} · {p.source as string}</span>
                  <span className="tabular-nums">
                    MRP {formatPaise(p.mrp_paise as number | null) || "—"} · SP {formatPaise(p.selling_price_paise as number | null) || "—"} · PP {formatPaise(p.purchase_price_paise as number | null) || "—"}
                    {p.price_unit ? ` (${p.price_unit as string})` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

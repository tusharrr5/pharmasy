import Link from "next/link";
import { Download, FileSpreadsheet, Plus, Search, Upload } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { Pagination } from "@/components/site/pagination";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { requireAdmin } from "@/lib/auth";
import { formatExpiry } from "@/lib/dates";
import { getDictionary } from "@/lib/i18n";
import { escapeLike } from "@/lib/inventory/identity";
import { formatPaise } from "@/lib/money";
import { bulkUpdateQuantities } from "./actions";

const PAGE_SIZE = 25;

export default async function InventoryPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const ctx = await requireAdmin();
  const { t, locale } = await getDictionary();
  const q = (sp.q ?? "").trim().slice(0, 100);
  const page = Math.max(1, Math.min(10_000, Number.parseInt(sp.page ?? "1", 10) || 1));
  const showArchived = sp.archived === "1";

  let query = ctx.supabase
    .from("admin_inventory")
    .select("id, medicine_id, name, strength, manufacturer, pack_size, batch_number, expiry_date, quantity, stock_unit, availability, mrp_paise, archived_at", { count: "exact" })
    .eq("pharmacy_id", ctx.pharmacy.id);
  query = showArchived ? query.not("archived_at", "is", null) : query.is("archived_at", null);
  if (q) query = query.ilike("search_text", `%${escapeLike(q.toLowerCase())}%`);
  const { data, count, error } = await query
    .order("name")
    .order("batch_number", { nullsFirst: true })
    .order("id")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (error) throw new Error(error.message);
  const rows = data ?? [];
  const manage = ctx.role !== "staff";

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[28px] font-semibold leading-tight text-foreground sm:text-[32px]">{t.admin.inventory.title}</h1>
          <p className="text-sm text-muted-foreground">{t.admin.inventory.intro}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/inventory/new" className={buttonVariants()} data-testid="add-medicine"><Plus aria-hidden />{t.admin.inventory.add}</Link>
          {manage ? <Link href="/admin/import" className={buttonVariants({ variant: "outline" })}><Upload aria-hidden />{t.admin.inventory.import}</Link> : null}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- file download from a route handler, not a page */}
          <a href="/admin/inventory/export" className={buttonVariants({ variant: "outline" })}><Download aria-hidden />{t.admin.inventory.export}</a>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- file download from a route handler, not a page */}
          <a href="/admin/inventory/template" className={buttonVariants({ variant: "ghost" })}><FileSpreadsheet aria-hidden />{t.admin.inventory.template}</a>
        </div>
      </div>
      {sp.saved ? <Alert variant="success">{t.admin.common.saved}</Alert> : null}

      <form method="get" className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3 sm:flex-row sm:items-end" role="search">
        <div className="flex-1 space-y-1">
          <Label htmlFor="q">{t.admin.inventory.search}</Label>
          <Input id="q" name="q" type="search" defaultValue={q} maxLength={100} />
        </div>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" name="archived" value="1" defaultChecked={showArchived} className="size-5" />
          {t.admin.common.showArchived}
        </label>
        <Button type="submit" variant="outline"><Search aria-hidden />{t.common.search}</Button>
      </form>

      {rows.length === 0 ? (
        <Alert variant="info">{t.admin.inventory.noItems}</Alert>
      ) : (
        <ActionForm action={bulkUpdateQuantities} className="space-y-3" testId="quick-update-form">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold">{t.admin.inventory.quickUpdate}</h2>
            <SubmitButton size="sm" pendingLabel={t.common.loading}>{t.admin.inventory.saveQuantities}</SubmitButton>
          </div>
          <ul className="divide-y divide-border rounded-xl border border-border bg-card" data-testid="inventory-list">
            {rows.map((r) => {
              const qty = r.quantity === null ? "" : String(Number(r.quantity));
              return (
                <li key={r.id as string} className="grid gap-2 p-3 sm:grid-cols-[1fr_auto_auto] sm:items-center" data-testid="inventory-row">
                  <div className="min-w-0">
                    <Link href={`/admin/inventory/${r.id}`} className="font-semibold text-brand underline-offset-2 hover:underline">
                      {r.name as string}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {[r.strength, r.pack_size, r.manufacturer].filter(Boolean).join(" · ")}
                      {r.batch_number ? ` · Batch ${r.batch_number}` : ""}
                      {r.expiry_date ? ` · Exp ${formatExpiry(r.expiry_date as string, locale)}` : ""}
                      {r.mrp_paise !== null ? ` · MRP ${formatPaise(r.mrp_paise as number)}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {r.archived_at ? <Badge variant="neutral">{t.admin.common.archived}</Badge> : null}
                    {r.availability !== "auto" ? <Badge variant="neutral">{t.availability[r.availability as "in_stock" | "low_stock" | "out_of_stock"]}</Badge> : null}
                  </div>
                  <div className="flex items-center gap-2">
                    <label htmlFor={`qty_${r.id}`} className="text-xs text-muted-foreground">{t.admin.inventory.fields.quantity}</label>
                    <input type="hidden" name={`orig_${r.id}`} value={qty} />
                    <Input id={`qty_${r.id}`} name={`qty_${r.id}`} defaultValue={qty} inputMode="decimal" className="w-28 text-right" aria-label={`${t.admin.inventory.fields.quantity}: ${r.name}`} />
                    {r.stock_unit ? <span className="text-xs text-muted-foreground">{r.stock_unit as string}</span> : null}
                  </div>
                </li>
              );
            })}
          </ul>
          <SubmitButton pendingLabel={t.common.loading}>{t.admin.inventory.saveQuantities}</SubmitButton>
        </ActionForm>
      )}
      <Pagination basePath="/admin/inventory" params={{ q: q || undefined, archived: showArchived ? "1" : undefined }} page={page} pageSize={PAGE_SIZE} total={count ?? 0} t={t} locale={locale} />
    </div>
  );
}

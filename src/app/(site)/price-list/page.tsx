import type { Metadata } from "next";
import Link from "next/link";
import { CalendarCheck2, FileText, Search, SearchX } from "lucide-react";
import { EmptyState, PageShell, PageTitle } from "@/components/site/bits";
import { Pagination } from "@/components/site/pagination";
import { PrintButton } from "@/components/site/print-button";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { formatDateTimeIST } from "@/lib/dates";
import { getDictionary } from "@/lib/i18n";
import { formatPaise } from "@/lib/money";
import { getCurrentBundle, searchInventory } from "@/lib/public-data";
import { parseInventorySearch } from "@/lib/search-params";
import type { PublicInventoryRow } from "@/lib/supabase/types";

export const metadata: Metadata = { title: "Price list" };

const PAGE_SIZE = 50;

export default async function PriceListPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { bundle, slug } = await getCurrentBundle();
  if (!bundle || !slug) return null;
  const { profile, documents } = bundle;
  const { t, locale } = await getDictionary(profile.default_language);
  const sp = parseInventorySearch(await searchParams);
  const fields = new Set(profile.public_inventory_fields);
  const priceCols: Array<{ key: string; label: string; get: (r: PublicInventoryRow) => number | null; emphasis?: boolean }> = [];
  const hospital = profile.pharmacy_type === "hospital";
  if (fields.has("purchase_price")) priceCols.push({ key: "pp", label: t.price.purchasePrice, get: (r) => r.purchase_price_paise, emphasis: hospital });
  if (fields.has("selling_price")) priceCols.push({ key: "sp", label: t.price.sellingPrice, get: (r) => r.selling_price_paise, emphasis: hospital });
  if (fields.has("ptr")) priceCols.push({ key: "ptr", label: t.price.ptr, get: (r) => r.ptr_paise });
  if (fields.has("ptc")) priceCols.push({ key: "ptc", label: t.price.ptc, get: (r) => r.ptc_paise });
  if (fields.has("mrp")) priceCols.push({ key: "mrp", label: t.price.mrp, get: (r) => r.mrp_paise });
  const priceDocs = documents.filter((d) => d.kind === "price_list");
  const enabled = (profile.show_price_list || hospital) && priceCols.length > 0;

  if (!enabled) {
    return (
      <PageShell>
        <PageTitle title={t.price.title} />
        <Alert variant="info" title={t.price.notPublished} />
      </PageShell>
    );
  }

  const result = profile.stock_last_confirmed_at
    ? await searchInventory(slug, profile.id, { q: sp.q, page: sp.page, pageSize: PAGE_SIZE })
    : { rows: [], total: 0 };

  const card = "rounded-xl border border-border bg-card shadow-[var(--shadow-card)]";
  return (
    <PageShell>
      <PageTitle eyebrow={t.site.eyebrow} title={t.price.title} intro={hospital ? t.price.hospitalIntro : t.price.intro} actions={<PrintButton label={t.common.print} />} />
      <section aria-label={t.site.register.publication} className={`${card} flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:gap-6 sm:p-6`}>
        <div className="flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-tint text-brand"><CalendarCheck2 aria-hidden className="size-5" /></span>
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.08em] text-subtle">{t.price.lastPriceUpdate}</p>
            <p className="tabular text-[15px] font-semibold" data-testid="price-updated-at">{formatDateTimeIST(profile.stock_data_published_at, locale) || t.common.notAvailable}</p>
          </div>
        </div>
        <div className="space-y-1 text-sm text-muted-foreground sm:border-l sm:border-border sm:pl-6">
          <p>{t.price.notProvidedNote}</p>
          {profile.price_list_note ? <p>{profile.price_list_note}</p> : null}
        </div>
      </section>

      <form method="get" action="/price-list" role="search" aria-label={t.site.register.filters} className={`${card} flex flex-col gap-3 p-4 sm:flex-row sm:items-end sm:p-5 no-print`}>
        <div className="flex-1 space-y-1.5">
          <Label htmlFor="q">{t.stock.searchLabel}</Label>
          <div className="relative">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" />
            <Input id="q" name="q" type="search" defaultValue={sp.q} maxLength={100} placeholder={t.stock.searchPlaceholder} className="pl-9" />
          </div>
        </div>
        <div className="flex gap-2">
          <Button type="submit" className="flex-1 sm:flex-none"><Search aria-hidden />{t.common.search}</Button>
          {sp.q ? <Link href="/price-list" className={buttonVariants({ variant: "ghost" })}>{t.common.clear}</Link> : null}
        </div>
      </form>

      {result.rows.length === 0 ? (
        <EmptyState title={sp.q ? t.stock.noResults : t.stock.empty} icon={sp.q ? <SearchX aria-hidden className="size-5" /> : undefined} />
      ) : (
        <>
          <div role="region" aria-label={t.price.title} tabIndex={0} className={`${card} overflow-x-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring print:overflow-visible print:shadow-none`} data-testid="price-table">
            <table className="w-full border-collapse text-sm">
              <caption className="sr-only">{t.price.title}</caption>
              <thead className="border-b border-border bg-ivory text-left text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                <tr>
                  <th scope="col" className="min-w-[14rem] px-4 py-3 font-semibold">{t.stock.medicine}</th>
                  <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">{t.price.unit}</th>
                  {priceCols.map((c) => (
                    <th key={c.key} scope="col" className={`px-4 py-3 text-right font-semibold whitespace-nowrap ${c.emphasis ? "text-brand" : ""}`}>{c.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {result.rows.map((r) => (
                  <tr key={r.id} data-testid="price-row" className="align-top transition-colors duration-150 hover:bg-brand-tint/50">
                    <th scope="row" className="px-4 py-3.5 text-left font-normal">
                      <span className="block font-semibold text-foreground">{r.medicine_name}</span>
                      <span className="mt-0.5 block text-[13px] text-muted-foreground">
                        {[r.strength, r.pack_size, r.manufacturer].filter(Boolean).join(" · ")}
                      </span>
                    </th>
                    <td className="px-4 py-3.5">{r.price_unit || <span className="text-muted-foreground">—</span>}</td>
                    {priceCols.map((c) => {
                      const v = c.get(r);
                      return (
                        <td key={c.key} className={`tabular px-4 py-3.5 text-right whitespace-nowrap ${c.emphasis ? "font-semibold" : ""}`} data-col={c.key}>
                          {v === null ? <span className="text-muted-foreground" aria-label={t.common.notAvailable}>{t.price.notProvided}</span> : formatPaise(v)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination basePath="/price-list" params={{ q: sp.q }} page={sp.page} pageSize={PAGE_SIZE} total={result.total} t={t} locale={locale} />
        </>
      )}

      {priceDocs.length > 0 ? (
        <section aria-labelledby="price-docs" className={`${card} p-5 sm:p-6`}>
          <h2 id="price-docs" className="text-[17px] font-semibold">{t.price.priceDocuments}</h2>
          <ul className="mt-3 space-y-2">
            {priceDocs.map((d) => (
              <li key={d.id}>
                <a href={`/documents/${d.id}`} className="inline-flex min-h-11 items-center gap-2 font-medium text-brand underline-offset-4 hover:underline" rel="nofollow">
                  <FileText aria-hidden className="size-4" />
                  {d.title}
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </PageShell>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { FileText, Search } from "lucide-react";
import { PageTitle } from "@/components/site/bits";
import { Pagination } from "@/components/site/pagination";
import { PrintButton } from "@/components/site/print-button";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
      <>
        <PageTitle title={t.price.title} />
        <Alert variant="info" title={t.price.notPublished} />
      </>
    );
  }

  const result = profile.stock_last_confirmed_at
    ? await searchInventory(slug, profile.id, { q: sp.q, page: sp.page, pageSize: PAGE_SIZE })
    : { rows: [], total: 0 };

  return (
    <div className="space-y-5">
      <PageTitle title={t.price.title} intro={hospital ? t.price.hospitalIntro : t.price.intro} actions={<PrintButton label={t.common.print} />} />
      <Card>
        <CardContent className="space-y-1 pt-4 text-sm sm:pt-5">
          <p>
            {t.price.lastPriceUpdate}:{" "}
            <strong data-testid="price-updated-at">{formatDateTimeIST(profile.stock_data_published_at, locale) || t.common.notAvailable}</strong>
          </p>
          <p className="text-muted-foreground">{t.price.notProvidedNote}</p>
          {profile.price_list_note ? <p className="text-muted-foreground">{profile.price_list_note}</p> : null}
        </CardContent>
      </Card>

      <form method="get" action="/price-list" role="search" className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-end no-print">
        <div className="flex-1 space-y-1">
          <Label htmlFor="q">{t.stock.searchLabel}</Label>
          <Input id="q" name="q" type="search" defaultValue={sp.q} maxLength={100} placeholder={t.stock.searchPlaceholder} />
        </div>
        <Button type="submit"><Search aria-hidden />{t.common.search}</Button>
        {sp.q ? <Link href="/price-list" className={buttonVariants({ variant: "ghost" })}>{t.common.clear}</Link> : null}
      </form>

      {result.rows.length === 0 ? (
        <Alert variant="info" title={sp.q ? t.stock.noResults : t.stock.empty} />
      ) : (
        <>
          <div role="region" aria-label={t.price.title} tabIndex={0} className="overflow-x-auto rounded-xl border border-border bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" data-testid="price-table">
            <table className="w-full border-collapse text-sm">
              <caption className="sr-only">{t.price.title}</caption>
              <thead className="bg-muted text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th scope="col" className="px-3 py-2.5">{t.stock.medicine}</th>
                  <th scope="col" className="px-3 py-2.5">{t.price.unit}</th>
                  {priceCols.map((c) => (
                    <th key={c.key} scope="col" className={`px-3 py-2.5 text-right ${c.emphasis ? "text-brand" : ""}`}>{c.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {result.rows.map((r) => (
                  <tr key={r.id} data-testid="price-row">
                    <th scope="row" className="px-3 py-2.5 text-left font-semibold">
                      {r.medicine_name}
                      <span className="block text-xs font-normal text-muted-foreground">
                        {[r.strength, r.pack_size, r.manufacturer].filter(Boolean).join(" · ")}
                      </span>
                    </th>
                    <td className="px-3 py-2.5">{r.price_unit || <span className="text-muted-foreground">—</span>}</td>
                    {priceCols.map((c) => {
                      const v = c.get(r);
                      return (
                        <td key={c.key} className={`px-3 py-2.5 text-right tabular-nums ${c.emphasis ? "font-semibold" : ""}`} data-col={c.key}>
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
        <Card>
          <CardHeader><CardTitle>{t.price.priceDocuments}</CardTitle></CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {priceDocs.map((d) => (
                <li key={d.id}>
                  <a href={`/documents/${d.id}`} className="inline-flex items-center gap-2 font-medium text-brand underline" rel="nofollow">
                    <FileText aria-hidden className="size-4" />
                    {d.title}
                  </a>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

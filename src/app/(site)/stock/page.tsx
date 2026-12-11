import type { Metadata } from "next";
import Link from "next/link";
import { Download, Printer, Search } from "lucide-react";
import { PageTitle } from "@/components/site/bits";
import { InventoryCards, InventoryTable, stockColumns } from "@/components/site/inventory-view";
import { Pagination } from "@/components/site/pagination";
import { PrintButton } from "@/components/site/print-button";
import { StockStatus } from "@/components/site/stock-status";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { formatDateTimeIST } from "@/lib/dates";
import { getDictionary } from "@/lib/i18n";
import { fmt, formatNumber } from "@/lib/i18n/format";
import { getCurrentBundle, getManufacturers, iteratePublicInventory, searchInventory } from "@/lib/public-data";
import { AVAILABILITY_FILTERS, parseInventorySearch } from "@/lib/search-params";
import type { PublicInventoryRow } from "@/lib/supabase/types";

export const metadata: Metadata = { title: "Medicine stock list" };

const PAGE_SIZE = 25;

export default async function StockPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { bundle, slug } = await getCurrentBundle();
  if (!bundle || !slug) return null;
  const { profile } = bundle;
  const { t, locale } = await getDictionary(profile.default_language);
  const sp = parseInventorySearch(await searchParams);
  const columns = stockColumns(profile.public_inventory_fields, t, locale);
  const hasPublished = Boolean(profile.stock_last_confirmed_at);

  if (sp.view === "print" && hasPublished) {
    const rows: PublicInventoryRow[] = [];
    for await (const chunk of iteratePublicInventory(profile.id)) rows.push(...chunk);
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-bold">{t.stock.printTitle} — {profile.legal_name}</h1>
          <PrintButton label={t.common.print} />
        </div>
        <p className="text-sm">
          {t.stockStatus.lastConfirmed}: <strong>{formatDateTimeIST(profile.stock_last_confirmed_at, locale)}</strong> ·{" "}
          {fmt(t.stock.totalRecords, { count: formatNumber(rows.length, locale) })}
        </p>
        <InventoryTable rows={rows} columns={columns} t={t} />
      </div>
    );
  }

  const [result, manufacturers] = hasPublished
    ? await Promise.all([
        searchInventory(slug, profile.id, { q: sp.q, manufacturer: sp.mfr, availability: sp.av, page: sp.page, pageSize: PAGE_SIZE }),
        profile.public_inventory_fields.includes("manufacturer") ? getManufacturers(slug, profile.id) : Promise.resolve([]),
      ])
    : [{ rows: [], total: 0 }, []];

  const filtered = Boolean(sp.q || sp.mfr || sp.av);

  return (
    <div className="space-y-5">
      <PageTitle
        title={t.stock.title}
        intro={t.stock.intro}
        actions={
          hasPublished ? (
            <>
              <a href="/stock/download" className={buttonVariants({ variant: "outline" })} data-testid="download-csv">
                <Download aria-hidden />
                {t.common.downloadCsv}
              </a>
              <Link href="/stock?view=print" className={buttonVariants({ variant: "outline" })} prefetch={false}>
                <Printer aria-hidden />
                {t.common.print}
              </Link>
            </>
          ) : null
        }
      />

      <Card>
        <CardContent className="pt-4 sm:pt-5">
          <StockStatus profile={profile} t={t} locale={locale} />
        </CardContent>
      </Card>

      {!hasPublished ? (
        <Alert variant="info" title={t.stock.empty} />
      ) : (
        <>
          <form method="get" action="/stock" role="search" className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end no-print">
            <div className="space-y-1">
              <Label htmlFor="q">{t.stock.searchLabel}</Label>
              <Input id="q" name="q" type="search" defaultValue={sp.q} placeholder={t.stock.searchPlaceholder} autoComplete="off" maxLength={100} />
            </div>
            {manufacturers.length > 0 ? (
              <div className="space-y-1">
                <Label htmlFor="mfr">{t.stock.manufacturer}</Label>
                <Select id="mfr" name="mfr" defaultValue={sp.mfr ?? ""}>
                  <option value="">{t.stock.allManufacturers}</option>
                  {manufacturers.map((m) => (
                    <option key={m.manufacturer} value={m.manufacturer}>
                      {m.manufacturer} ({m.item_count})
                    </option>
                  ))}
                </Select>
              </div>
            ) : (
              <div className="hidden sm:block" />
            )}
            <div className="space-y-1">
              <Label htmlFor="av">{t.stock.availability}</Label>
              <Select id="av" name="av" defaultValue={sp.av ?? ""}>
                <option value="">{t.common.all}</option>
                {AVAILABILITY_FILTERS.map((a) => (
                  <option key={a} value={a}>{t.availability[a]}</option>
                ))}
              </Select>
            </div>
            <div className="flex gap-2">
              <Button type="submit">
                <Search aria-hidden />
                {t.common.search}
              </Button>
              {filtered ? (
                <Link href="/stock" className={buttonVariants({ variant: "ghost" })}>{t.common.clear}</Link>
              ) : null}
            </div>
          </form>

          {result.rows.length === 0 ? (
            <Alert variant="info" title={filtered ? t.stock.noResults : t.stock.empty} />
          ) : (
            <>
              <InventoryCards rows={result.rows} columns={columns} t={t} />
              <InventoryTable rows={result.rows} columns={columns} t={t} />
              <Pagination basePath="/stock" params={{ q: sp.q, mfr: sp.mfr, av: sp.av }} page={sp.page} pageSize={PAGE_SIZE} total={result.total} t={t} locale={locale} />
            </>
          )}
          <p className="text-xs text-muted-foreground">{t.stock.downloadNote}</p>
        </>
      )}
    </div>
  );
}

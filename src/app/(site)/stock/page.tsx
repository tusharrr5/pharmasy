import type { Metadata } from "next";
import Link from "next/link";
import { Download, Printer, Search, SearchX } from "lucide-react";
import { EmptyState, PageShell, PageTitle } from "@/components/site/bits";
import { InventoryCards, InventoryTable, registerColumns, type RegisterContext } from "@/components/site/inventory-view";
import { Pagination } from "@/components/site/pagination";
import { PrintButton } from "@/components/site/print-button";
import { StockStatus } from "@/components/site/stock-status";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { formatDateTimeIST } from "@/lib/dates";
import { getDictionary } from "@/lib/i18n";
import { fmt, formatNumber } from "@/lib/i18n/format";
import { getCurrentBundle, getManufacturers, iteratePublicInventory, searchInventory } from "@/lib/public-data";
import { AVAILABILITY_FILTERS, EXPIRY_FILTERS, parseInventorySearch } from "@/lib/search-params";
import type { PublicInventoryRow } from "@/lib/supabase/types";

export const metadata: Metadata = { title: "Medicine stock & expiry" };

const PAGE_SIZE = 25;

export default async function StockPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { bundle, slug } = await getCurrentBundle();
  if (!bundle || !slug) return null;
  const { profile } = bundle;
  const { t, locale } = await getDictionary(profile.default_language);
  const sp = parseInventorySearch(await searchParams);
  const ctx: RegisterContext = { fields: profile.public_inventory_fields, t, locale, nearDays: profile.near_expiry_days };
  const columns = registerColumns(ctx);
  const hasPublished = Boolean(profile.stock_last_confirmed_at);
  const expiryPublic = profile.public_inventory_fields.includes("expiry_date");
  const ex = expiryPublic ? sp.ex : undefined;

  if (sp.view === "print" && hasPublished) {
    const rows: PublicInventoryRow[] = [];
    for await (const chunk of iteratePublicInventory(profile.id)) rows.push(...chunk);
    return (
      <PageShell className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="font-display text-2xl font-semibold">{t.stock.printTitle} — {profile.legal_name}</h1>
          <PrintButton label={t.common.print} />
        </div>
        <p className="text-sm">
          {t.stockStatus.lastConfirmed}: <strong>{formatDateTimeIST(profile.stock_last_confirmed_at, locale)}</strong> ·{" "}
          {fmt(t.stock.totalRecords, { count: formatNumber(rows.length, locale) })}
        </p>
        <InventoryTable rows={rows} columns={columns} ctx={ctx} />
      </PageShell>
    );
  }

  const [result, manufacturers] = hasPublished
    ? await Promise.all([
        searchInventory(slug, profile.id, { q: sp.q, manufacturer: sp.mfr, availability: sp.av, expiry: ex, page: sp.page, pageSize: PAGE_SIZE }),
        profile.public_inventory_fields.includes("manufacturer") ? getManufacturers(slug, profile.id) : Promise.resolve([]),
      ])
    : [{ rows: [], total: 0 }, []];

  const filtered = Boolean(sp.q || sp.mfr || sp.av || ex);

  return (
    <PageShell>
      <PageTitle
        eyebrow={t.site.eyebrow}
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

      <section aria-label={t.site.register.publication} className="rounded-xl border border-border bg-card p-5 shadow-[var(--shadow-card)] sm:p-6">
        <StockStatus profile={profile} t={t} locale={locale} />
      </section>

      {!hasPublished ? (
        <EmptyState title={t.stock.empty} />
      ) : (
        <div className="space-y-5">
          <form
            method="get"
            action="/stock"
            role="search"
            aria-label={t.site.register.filters}
            className="grid gap-4 rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-card)] sm:grid-cols-2 sm:p-5 lg:grid-cols-[minmax(16rem,2fr)_repeat(3,minmax(10rem,1fr))_auto] lg:items-end no-print"
          >
            <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
              <Label htmlFor="q">{t.stock.searchLabel}</Label>
              <div className="relative">
                <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" />
                <Input id="q" name="q" type="search" defaultValue={sp.q} placeholder={t.stock.searchPlaceholder} autoComplete="off" maxLength={100} className="pl-9" />
              </div>
            </div>
            {manufacturers.length > 0 ? (
              <div className="space-y-1.5">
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
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="av">{t.stock.availability}</Label>
              <Select id="av" name="av" defaultValue={sp.av ?? ""}>
                <option value="">{t.common.all}</option>
                {AVAILABILITY_FILTERS.map((a) => (
                  <option key={a} value={a}>{t.availability[a]}</option>
                ))}
              </Select>
            </div>
            {expiryPublic ? (
              <div className="space-y-1.5">
                <Label htmlFor="ex">{t.site.expiry.label}</Label>
                <Select id="ex" name="ex" defaultValue={ex ?? ""}>
                  <option value="">{t.common.all}</option>
                  {EXPIRY_FILTERS.map((e) => (
                    <option key={e} value={e}>{t.site.expiry[e]}</option>
                  ))}
                </Select>
              </div>
            ) : null}
            <div className="flex gap-2 sm:col-span-2 lg:col-span-1">
              <Button type="submit" className="flex-1 lg:flex-none">
                <Search aria-hidden />
                {t.common.search}
              </Button>
              {filtered ? (
                <Link href="/stock" className={buttonVariants({ variant: "ghost" })}>{t.common.clear}</Link>
              ) : null}
            </div>
          </form>

          {result.rows.length === 0 ? (
            <EmptyState title={filtered ? t.stock.noResults : t.stock.empty} icon={filtered ? <SearchX aria-hidden className="size-5" /> : undefined} />
          ) : (
            <>
              <InventoryCards rows={result.rows} columns={columns} ctx={ctx} />
              <InventoryTable rows={result.rows} columns={columns} ctx={ctx} />
              <Pagination basePath="/stock" params={{ q: sp.q, mfr: sp.mfr, av: sp.av, ex }} page={sp.page} pageSize={PAGE_SIZE} total={result.total} t={t} locale={locale} />
            </>
          )}
          <div className="space-y-1 text-xs leading-relaxed text-muted-foreground">
            {expiryPublic ? <p>{fmt(t.site.expiry.nearNote, { days: profile.near_expiry_days })}</p> : null}
            <p>{t.stock.downloadNote}</p>
          </div>
        </div>
      )}
    </PageShell>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { DefinitionGrid, PageShell, PageTitle, formatAddress } from "@/components/site/bits";
import { BusinessHours } from "@/components/site/hours";
import { LicenceCards } from "@/components/site/licence-list";
import { PharmacistCards } from "@/components/site/pharmacist-list";
import { PrintButton } from "@/components/site/print-button";
import { StockStatus } from "@/components/site/stock-status";
import { formatDateTimeIST } from "@/lib/dates";
import { getDictionary } from "@/lib/i18n";
import { fmt, formatNumber } from "@/lib/i18n/format";
import { getCurrentBundle } from "@/lib/public-data";
import { currentOrigin } from "@/lib/tenant";

export const metadata: Metadata = { title: "Mandatory disclosure" };

const linkCls = "inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand underline-offset-4 hover:underline no-print";

/** Numbered, print-friendly document section. */
function DisclosureSection({ n, id, title, children, plain = false }: { n: number; id: string; title: string; children: React.ReactNode; plain?: boolean }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-24 space-y-4">
      <h2 id={`${id}-h`} className="flex items-baseline gap-3 font-display text-[22px] font-semibold text-foreground sm:text-2xl">
        <span className="tabular font-sans text-sm font-semibold text-brand-2" aria-hidden>{String(n).padStart(2, "0")}</span>
        {title}
      </h2>
      {plain ? children : <div className="print-break-avoid rounded-xl border border-border bg-card p-5 shadow-[var(--shadow-card)] sm:p-6 print:shadow-none">{children}</div>}
    </section>
  );
}

export default async function DisclosurePage() {
  const { bundle } = await getCurrentBundle();
  if (!bundle) return null;
  const { profile: p, licences, pharmacists } = bundle;
  const { t, locale } = await getDictionary(p.default_language);
  const website = p.website_url || (await currentOrigin());
  const na = t.common.notAvailable;
  const fields = new Set(p.public_inventory_fields);
  const priceFields = [
    fields.has("purchase_price") && t.price.purchasePrice,
    fields.has("selling_price") && t.price.sellingPrice,
    fields.has("ptr") && t.price.ptr,
    fields.has("ptc") && t.price.ptc,
    fields.has("mrp") && t.price.mrp,
  ].filter(Boolean) as string[];

  const sections = [
    { id: "identification", title: t.disclosure.identification },
    { id: "premises", title: t.site.disclosure.premises },
    { id: "licences", title: t.disclosure.licences },
    { id: "pharmacists", title: t.disclosure.pharmacists },
    { id: "stock", title: t.disclosure.stock },
    { id: "prices", title: t.disclosure.prices },
    { id: "contact", title: t.site.disclosure.contactHours },
    { id: "other", title: t.site.disclosure.other },
  ];

  return (
    <PageShell data-testid="disclosure-page">
      <PageTitle eyebrow={t.site.eyebrow} title={t.disclosure.title} intro={t.disclosure.intro} actions={<PrintButton label={t.disclosure.printVersion} />} />
      <div className="grid gap-10 lg:grid-cols-[13rem_minmax(0,1fr)] xl:gap-14">
        <nav aria-label={t.site.disclosure.onThisPage} className="hidden lg:block no-print">
          <div className="sticky top-24 space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-subtle">{t.site.disclosure.onThisPage}</p>
            <ol className="space-y-0.5 border-l border-border text-sm">
              {sections.map((s, i) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="-ml-px flex gap-2 border-l-2 border-transparent py-1.5 pl-3 text-muted-foreground transition-colors duration-150 hover:border-brand hover:text-brand">
                    <span className="tabular text-subtle">{i + 1}.</span>
                    {s.title}
                  </a>
                </li>
              ))}
            </ol>
          </div>
        </nav>

        <div className="min-w-0 space-y-10">
          <DisclosureSection n={1} id="identification" title={t.disclosure.identification}>
            <DefinitionGrid
              items={[
                { label: t.disclosure.registeredName, value: p.legal_name, testId: "disclosure-legal-name" },
                { label: t.disclosure.pharmacyType, value: t.pharmacyType[p.pharmacy_type] },
                ...(p.institution_name ? [{ label: t.disclosure.institution, value: p.institution_name }] : []),
                { label: t.disclosure.website, value: <a className="break-all text-brand underline underline-offset-4" href={website}>{website}</a> },
              ]}
            />
          </DisclosureSection>

          <DisclosureSection n={2} id="premises" title={t.site.disclosure.premises}>
            <DefinitionGrid
              items={[
                { label: t.disclosure.address, value: formatAddress(p), wide: true },
                { label: t.disclosure.district, value: p.district },
                { label: t.disclosure.state, value: p.state },
                { label: t.disclosure.pin, value: <span className="tabular">{p.pin_code}</span>, testId: "disclosure-pin" },
              ]}
            />
          </DisclosureSection>

          <DisclosureSection n={3} id="licences" title={t.disclosure.licences} plain>
            <LicenceCards licences={licences} t={t} locale={locale} compact />
          </DisclosureSection>

          <DisclosureSection n={4} id="pharmacists" title={t.disclosure.pharmacists} plain>
            <PharmacistCards pharmacists={pharmacists} t={t} locale={locale} compact />
          </DisclosureSection>

          <DisclosureSection n={5} id="stock" title={t.disclosure.stock}>
            <div className="space-y-3">
              <StockStatus profile={p} t={t} locale={locale} />
              {p.stock_record_count > 0 ? <p className="text-sm">{fmt(t.stock.totalRecords, { count: formatNumber(p.stock_record_count, locale) })}</p> : null}
              <Link className={linkCls} href="/stock">{t.home.viewStock}<ArrowRight aria-hidden className="size-4" /></Link>
            </div>
          </DisclosureSection>

          <DisclosureSection n={6} id="prices" title={t.disclosure.prices}>
            <div className="space-y-2 text-sm">
              {priceFields.length > 0 && (p.show_price_list || p.pharmacy_type === "hospital") ? (
                <>
                  <p>{p.pharmacy_type === "hospital" ? t.price.hospitalIntro : t.price.intro}</p>
                  <p className="text-muted-foreground">{priceFields.join(" · ")}</p>
                  <Link className={linkCls} href="/price-list">{t.home.viewPriceList}<ArrowRight aria-hidden className="size-4" /></Link>
                </>
              ) : fields.has("mrp") ? (
                <p>{t.price.mrp}: {t.stock.title}</p>
              ) : (
                <p className="text-muted-foreground">{t.price.notPublished}</p>
              )}
            </div>
          </DisclosureSection>

          <DisclosureSection n={7} id="contact" title={t.site.disclosure.contactHours}>
            <div className="grid gap-6 md:grid-cols-2">
              <DefinitionGrid
                className="sm:grid-cols-1"
                items={[
                  { label: t.contact.phone, value: p.phone || na, muted: !p.phone },
                  ...(p.alternate_phone ? [{ label: t.site.premises.alternatePhone, value: p.alternate_phone }] : []),
                  { label: t.contact.email, value: p.email || na, muted: !p.email },
                ]}
              />
              <div>
                <p className="mb-2 text-xs font-medium uppercase tracking-[0.08em] text-subtle">{t.contact.hours}</p>
                <BusinessHours hours={p.business_hours} note={p.hours_note} t={t} />
              </div>
            </div>
          </DisclosureSection>

          <DisclosureSection n={8} id="other" title={t.site.disclosure.other}>
            <div className="space-y-5">
              <DefinitionGrid
                items={[
                  { label: t.stockStatus.lastConfirmed, value: formatDateTimeIST(p.stock_last_confirmed_at, locale) || na, muted: !p.stock_last_confirmed_at },
                  { label: t.stockStatus.lastPublished, value: formatDateTimeIST(p.stock_data_published_at, locale) || na, muted: !p.stock_data_published_at },
                  { label: t.disclosure.profileUpdated, value: formatDateTimeIST(p.profile_updated_at, locale) },
                ]}
              />
              {p.disclosure_note ? (
                <div className="border-t border-border pt-4">
                  <p className="text-xs font-medium uppercase tracking-[0.08em] text-subtle">{t.disclosure.note}</p>
                  <p className="mt-1 whitespace-pre-line text-[15px]">{p.disclosure_note}</p>
                </div>
              ) : null}
            </div>
          </DisclosureSection>

          <p className="text-xs text-muted-foreground">{t.common.notOfficial}</p>
        </div>
      </div>
    </PageShell>
  );
}

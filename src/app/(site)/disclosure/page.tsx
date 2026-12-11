import type { Metadata } from "next";
import Link from "next/link";
import { DefinitionGrid, PageTitle, formatAddress } from "@/components/site/bits";
import { LicenceCards } from "@/components/site/licence-list";
import { PharmacistCards } from "@/components/site/pharmacist-list";
import { PrintButton } from "@/components/site/print-button";
import { StockStatus } from "@/components/site/stock-status";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTimeIST } from "@/lib/dates";
import { getDictionary } from "@/lib/i18n";
import { fmt, formatNumber } from "@/lib/i18n/format";
import { getCurrentBundle } from "@/lib/public-data";
import { currentOrigin } from "@/lib/tenant";

export const metadata: Metadata = { title: "Mandatory disclosure" };

export default async function DisclosurePage() {
  const { bundle } = await getCurrentBundle();
  if (!bundle) return null;
  const { profile: p, licences, pharmacists } = bundle;
  const { t, locale } = await getDictionary(p.default_language);
  const website = p.website_url || (await currentOrigin());
  const fields = new Set(p.public_inventory_fields);
  const priceFields = [
    fields.has("purchase_price") && t.price.purchasePrice,
    fields.has("selling_price") && t.price.sellingPrice,
    fields.has("ptr") && t.price.ptr,
    fields.has("ptc") && t.price.ptc,
    fields.has("mrp") && t.price.mrp,
  ].filter(Boolean) as string[];

  return (
    <div className="space-y-6" data-testid="disclosure-page">
      <PageTitle title={t.disclosure.title} intro={t.disclosure.intro} actions={<PrintButton label={t.disclosure.printVersion} />} />

      <Card>
        <CardHeader><CardTitle>{t.disclosure.identification}</CardTitle></CardHeader>
        <CardContent>
          <DefinitionGrid
            items={[
              { label: t.disclosure.registeredName, value: p.legal_name, testId: "disclosure-legal-name" },
              { label: t.disclosure.pharmacyType, value: t.pharmacyType[p.pharmacy_type] },
              ...(p.institution_name ? [{ label: t.disclosure.institution, value: p.institution_name }] : []),
              { label: t.disclosure.address, value: formatAddress(p) },
              { label: t.disclosure.district, value: p.district },
              { label: t.disclosure.state, value: p.state },
              { label: t.disclosure.pin, value: p.pin_code, testId: "disclosure-pin" },
              { label: t.disclosure.website, value: <a className="break-all text-brand underline" href={website}>{website}</a> },
              ...(p.phone ? [{ label: t.contact.phone, value: p.phone }] : []),
              ...(p.email ? [{ label: t.contact.email, value: p.email }] : []),
            ]}
          />
        </CardContent>
      </Card>

      <section aria-labelledby="licences-h" className="space-y-3">
        <h2 id="licences-h" className="text-lg font-semibold">{t.disclosure.licences}</h2>
        <LicenceCards licences={licences} t={t} locale={locale} />
      </section>

      <section aria-labelledby="pharmacists-h" className="space-y-3">
        <h2 id="pharmacists-h" className="text-lg font-semibold">{t.disclosure.pharmacists}</h2>
        <PharmacistCards pharmacists={pharmacists} t={t} locale={locale} />
      </section>

      <Card>
        <CardHeader><CardTitle>{t.disclosure.stock}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <StockStatus profile={p} t={t} locale={locale} />
          {p.stock_record_count > 0 ? <p className="text-sm">{fmt(t.stock.totalRecords, { count: formatNumber(p.stock_record_count, locale) })}</p> : null}
          <Link className="font-semibold text-brand underline" href="/stock">{t.home.viewStock} →</Link>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t.disclosure.prices}</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-sm">
          {priceFields.length > 0 && (p.show_price_list || p.pharmacy_type === "hospital") ? (
            <>
              <p>{p.pharmacy_type === "hospital" ? t.price.hospitalIntro : t.price.intro}</p>
              <p className="text-muted-foreground">{priceFields.join(" · ")}</p>
              <Link className="font-semibold text-brand underline" href="/price-list">{t.home.viewPriceList} →</Link>
            </>
          ) : fields.has("mrp") ? (
            <p>{t.price.mrp}: {t.stock.title}</p>
          ) : (
            <p className="text-muted-foreground">{t.price.notPublished}</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t.disclosure.timestamps}</CardTitle></CardHeader>
        <CardContent>
          <DefinitionGrid
            items={[
              { label: t.stockStatus.lastConfirmed, value: formatDateTimeIST(p.stock_last_confirmed_at, locale) || t.common.notAvailable },
              { label: t.stockStatus.lastPublished, value: formatDateTimeIST(p.stock_data_published_at, locale) || t.common.notAvailable },
              { label: t.disclosure.profileUpdated, value: formatDateTimeIST(p.profile_updated_at, locale) },
            ]}
          />
        </CardContent>
      </Card>

      {p.disclosure_note ? (
        <Card>
          <CardHeader><CardTitle>{t.disclosure.note}</CardTitle></CardHeader>
          <CardContent><p className="whitespace-pre-line text-sm">{p.disclosure_note}</p></CardContent>
        </Card>
      ) : null}
      <p className="text-xs text-muted-foreground">{t.common.notOfficial}</p>
    </div>
  );
}

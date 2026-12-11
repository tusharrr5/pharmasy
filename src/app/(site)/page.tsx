import type { Metadata } from "next";
import { Credentials, DisclosureCallout, InformationSummary, LicensedPremisesCard, MedicineStockPreview, OverdueNotice, PharmacyHero } from "@/components/site/home-sections";
import { registerColumns, type RegisterContext } from "@/components/site/inventory-view";
import { pharmacyName } from "@/components/site/site-header";
import { getDictionary } from "@/lib/i18n";
import { getCurrentBundle, searchInventory } from "@/lib/public-data";

export async function generateMetadata(): Promise<Metadata> {
  const { bundle } = await getCurrentBundle();
  if (!bundle) return {};
  const p = bundle.profile;
  return {
    title: `${pharmacyName(p)} – ${p.city}`,
    description: `Licensed pharmacy in ${p.city}, ${p.district}, ${p.state}. Drug licence, registered pharmacist, medicine stock with expiry, and published prices.`,
    robots: p.is_demo ? { index: false, follow: false } : undefined,
  };
}

const PREVIEW_ROWS = 5;

export default async function HomePage() {
  const { bundle, slug } = await getCurrentBundle();
  if (!bundle || !slug) return null;
  const { profile, licences, pharmacists } = bundle;
  const { t, locale } = await getDictionary(profile.default_language);
  const ctx: RegisterContext = { fields: profile.public_inventory_fields, t, locale, nearDays: profile.near_expiry_days };

  // Preview: real published records, currently available ones first (alphabetical).
  const preview = profile.stock_last_confirmed_at
    ? await searchInventory(slug, profile.id, { availability: "available", page: 1, pageSize: PREVIEW_ROWS })
    : { rows: [], total: 0 };

  return (
    <>
      <PharmacyHero profile={profile} t={t} locale={locale} />
      <div className="container-site space-y-10 py-10 lg:space-y-12 lg:py-12">
        <OverdueNotice profile={profile} t={t} />
        <InformationSummary profile={profile} licences={licences} pharmacists={pharmacists} t={t} locale={locale} />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(19rem,3fr)]">
          <MedicineStockPreview rows={preview.rows} columns={registerColumns(ctx)} ctx={ctx} />
          <LicensedPremisesCard profile={profile} t={t} />
        </div>
        <Credentials licences={licences} pharmacists={pharmacists} t={t} locale={locale} />
        <DisclosureCallout t={t} />
      </div>
    </>
  );
}

import type { Metadata } from "next";
import { PageShell, PageTitle } from "@/components/site/bits";
import { PharmacistCards } from "@/components/site/pharmacist-list";
import { getDictionary } from "@/lib/i18n";
import { getCurrentBundle } from "@/lib/public-data";

export const metadata: Metadata = { title: "Registered pharmacist" };

export default async function PharmacistPage() {
  const { bundle } = await getCurrentBundle();
  if (!bundle) return null;
  const { t, locale } = await getDictionary(bundle.profile.default_language);
  return (
    <PageShell>
      <PageTitle eyebrow={t.site.eyebrow} title={bundle.pharmacists.length > 1 ? t.pharmacist.titlePlural : t.pharmacist.title} intro={t.pharmacist.intro} />
      <PharmacistCards pharmacists={bundle.pharmacists} t={t} locale={locale} />
    </PageShell>
  );
}

import type { Metadata } from "next";
import { PageShell, PageTitle } from "@/components/site/bits";
import { LicenceCards } from "@/components/site/licence-list";
import { getDictionary } from "@/lib/i18n";
import { getCurrentBundle } from "@/lib/public-data";

export const metadata: Metadata = { title: "Drug licence details" };

export default async function LicencePage() {
  const { bundle } = await getCurrentBundle();
  if (!bundle) return null;
  const { t, locale } = await getDictionary(bundle.profile.default_language);
  return (
    <PageShell>
      <PageTitle eyebrow={t.site.eyebrow} title={t.licence.title} intro={t.licence.intro} />
      <LicenceCards licences={bundle.licences} profile={bundle.profile} t={t} locale={locale} />
      <p className="text-xs leading-relaxed text-muted-foreground">{t.licence.verifyNote}</p>
    </PageShell>
  );
}

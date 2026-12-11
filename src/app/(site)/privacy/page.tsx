import type { Metadata } from "next";
import { PageTitle } from "@/components/site/bits";
import { Card, CardContent } from "@/components/ui/card";
import { getDictionary } from "@/lib/i18n";
import { fmt } from "@/lib/i18n/format";
import { privacyContent } from "@/lib/i18n/privacy";
import { getCurrentBundle } from "@/lib/public-data";

export const metadata: Metadata = { title: "Privacy policy" };

export default async function PrivacyPage() {
  const { bundle } = await getCurrentBundle();
  if (!bundle) return null;
  const { t, locale } = await getDictionary(bundle.profile.default_language);
  return (
    <>
      <PageTitle title={t.privacy.title} />
      <Card>
        <CardContent className="space-y-5 pt-4 sm:pt-5">
          {privacyContent[locale].map((section) => (
            <section key={section.h} className="space-y-2">
              <h2 className="text-lg font-semibold">{section.h}</h2>
              {section.p.map((para) => (
                <p key={para.slice(0, 40)} className="text-sm leading-relaxed text-foreground/90">
                  {fmt(para, { name: bundle.profile.legal_name })}
                </p>
              ))}
            </section>
          ))}
        </CardContent>
      </Card>
    </>
  );
}

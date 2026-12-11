import type { Metadata } from "next";
import { PageShell, PageTitle } from "@/components/site/bits";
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
    <PageShell>
      <PageTitle title={t.privacy.title} />
      <article className="max-w-3xl space-y-7 rounded-xl border border-border bg-card p-6 shadow-[var(--shadow-card)] sm:p-8">
        {privacyContent[locale].map((section) => (
          <section key={section.h} className="space-y-2">
            <h2 className="font-display text-xl font-semibold text-foreground">{section.h}</h2>
            {section.p.map((para) => (
              <p key={para.slice(0, 40)} className="text-[15px] leading-relaxed text-foreground/90">
                {fmt(para, { name: bundle.profile.legal_name })}
              </p>
            ))}
          </section>
        ))}
      </article>
    </PageShell>
  );
}

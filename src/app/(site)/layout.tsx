import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader } from "@/components/site/site-header";
import { getDictionary } from "@/lib/i18n";
import { getCurrentBundle } from "@/lib/public-data";
import { currentPath } from "@/lib/request";
import { brandStyle } from "@/lib/utils";

/** Demo pharmacies are never indexed by search engines (on every page). */
export async function generateMetadata(): Promise<Metadata> {
  const { bundle } = await getCurrentBundle();
  return bundle?.profile.is_demo ? { robots: { index: false, follow: false } } : {};
}

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const { bundle } = await getCurrentBundle();
  if (!bundle) notFound();
  const { profile } = bundle;
  const { t, locale } = await getDictionary(profile.default_language);
  const path = await currentPath();
  return (
    <div style={brandStyle(profile.brand_primary, profile.brand_secondary)} className="flex min-h-dvh flex-col" lang={locale}>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-card focus:p-3">
        {t.common.skipToContent}
      </a>
      {profile.is_demo ? (
        <div role="note" className="bg-warning-soft px-4 py-2 text-center text-sm font-semibold text-warning" data-testid="demo-banner">
          {t.common.demoBanner}
        </div>
      ) : null}
      <SiteHeader profile={profile} t={t} locale={locale} path={path} />
      <main id="main" className="mx-auto min-h-dvh w-full max-w-6xl flex-1 px-4 py-6">
        {children}
      </main>
      <SiteFooter profile={profile} t={t} />
    </div>
  );
}

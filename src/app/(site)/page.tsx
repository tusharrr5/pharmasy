import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck, FileText, MapPin, Phone, Pill, Mail, ArrowRight } from "lucide-react";
import { PharmacistPhoto, formatAddress } from "@/components/site/bits";
import { StockStatus } from "@/components/site/stock-status";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getDictionary } from "@/lib/i18n";
import { fmt, formatNumber } from "@/lib/i18n/format";
import { getCurrentBundle } from "@/lib/public-data";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const { bundle } = await getCurrentBundle();
  if (!bundle) return {};
  const p = bundle.profile;
  return {
    title: `${p.display_name || p.legal_name} – ${p.city}`,
    description: `Licensed pharmacy in ${p.city}, ${p.district}, ${p.state}. Drug licence, registered pharmacist and medicine stock list.`,
    robots: p.is_demo ? { index: false, follow: false } : undefined,
  };
}

export default async function HomePage() {
  const { bundle } = await getCurrentBundle();
  if (!bundle) return null;
  const { profile, licences, pharmacists } = bundle;
  const { t, locale } = await getDictionary(profile.default_language);
  const name = profile.display_name || profile.legal_name;
  const showPrices = profile.show_price_list || profile.pharmacy_type === "hospital";

  return (
    <div className="space-y-6">
      <section aria-labelledby="pharmacy-name" className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge>{t.pharmacyType[profile.pharmacy_type]}</Badge>
          {profile.institution_name ? <Badge variant="neutral">{profile.institution_name}</Badge> : null}
        </div>
        <h1 id="pharmacy-name" className="text-2xl font-bold tracking-tight sm:text-3xl" data-testid="pharmacy-name">
          {name}
        </h1>
        {profile.display_name && profile.display_name !== profile.legal_name ? (
          <p className="text-sm text-muted-foreground">{profile.legal_name}</p>
        ) : null}
        <p className="max-w-2xl text-sm text-muted-foreground">{t.home.intro}</p>
      </section>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><MapPin aria-hidden className="size-4 text-brand" />{t.home.address}</CardTitle>
          </CardHeader>
          <CardContent>
            <address className="not-italic text-sm leading-relaxed" data-testid="home-address">
              {formatAddress(profile)}
              <br />
              {t.disclosure.district}: {profile.district}
              <br />
              {profile.state} – {profile.pin_code}
            </address>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><FileText aria-hidden className="size-4 text-brand" />{t.home.licenceSummary}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {licences.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t.home.noLicence}</p>
            ) : (
              <ul className="space-y-2" data-testid="home-licences">
                {licences.map((l) => (
                  <li key={l.id} className="text-sm">
                    <span className="block font-mono text-base font-semibold">{l.licence_number}</span>
                    <span className="text-muted-foreground">{[l.licence_type, `${t.home.holder}: ${l.holder_name}`].filter(Boolean).join(" · ")}</span>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/licence" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
              {t.home.viewLicence}
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><BadgeCheck aria-hidden className="size-4 text-brand" />{t.home.pharmacistSummary}</CardTitle>
          </CardHeader>
          <CardContent>
            {pharmacists.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t.home.noPharmacist}</p>
            ) : (
              <ul className="space-y-3" data-testid="home-pharmacists">
                {pharmacists.slice(0, 3).map((p) => (
                  <li key={p.id} className="flex items-center gap-3">
                    <PharmacistPhoto path={p.photo_path} alt={fmt(t.pharmacist.photoOf, { name: p.full_name })} size={56} />
                    <div className="min-w-0 text-sm">
                      <p className="font-semibold">{p.full_name}</p>
                      <p className="text-muted-foreground">
                        {t.home.registrationNo}: <span className="font-mono text-foreground">{p.registration_number}</span>
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="md:col-span-2 lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Pill aria-hidden className="size-4 text-brand" />{t.home.stockStatus}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <StockStatus profile={profile} t={t} locale={locale} />
            {profile.stock_record_count > 0 ? (
              <p className="text-sm text-muted-foreground">{fmt(t.home.records, { count: formatNumber(profile.stock_record_count, locale) })}</p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Link href="/stock" className={cn(buttonVariants({ size: "lg" }))} data-testid="view-stock">
                {t.home.viewStock}
                <ArrowRight aria-hidden />
              </Link>
              {showPrices ? (
                <Link href="/price-list" className={cn(buttonVariants({ variant: "outline", size: "lg" }))}>
                  {t.home.viewPriceList}
                </Link>
              ) : null}
              <Link href="/disclosure" className={cn(buttonVariants({ variant: "ghost", size: "lg" }))}>
                {t.home.viewDisclosure}
              </Link>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Phone aria-hidden className="size-4 text-brand" />{t.home.contactTitle}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {profile.phone ? (
              <p>
                <a className="font-semibold text-brand underline underline-offset-2" href={`tel:${profile.phone.replace(/[^0-9+]/g, "")}`}>
                  {profile.phone}
                </a>
              </p>
            ) : null}
            {profile.email ? (
              <p className="flex items-center gap-1.5 break-all">
                <Mail aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                <a className="underline underline-offset-2" href={`mailto:${profile.email}`}>{profile.email}</a>
              </p>
            ) : null}
            <Link href="/contact" className="inline-block font-medium text-brand underline underline-offset-2">
              {t.contact.hours} →
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

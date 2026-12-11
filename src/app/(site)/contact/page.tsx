import type { Metadata } from "next";
import { Clock3, ExternalLink, Mail, MapPin, Phone } from "lucide-react";
import { PageShell, PageTitle, directionsUrl, formatAddress } from "@/components/site/bits";
import { BusinessHours } from "@/components/site/hours";
import { pharmacyName, telHref } from "@/components/site/site-header";
import { buttonVariants } from "@/components/ui/button";
import { getDictionary } from "@/lib/i18n";
import { getCurrentBundle } from "@/lib/public-data";

export const metadata: Metadata = { title: "Contact" };

const card = "rounded-xl border border-border bg-card p-5 shadow-[var(--shadow-card)] sm:p-6";
const row = "flex items-start gap-3";
const icon = "mt-0.5 size-[18px] shrink-0 text-brand";
const label = "text-xs font-medium uppercase tracking-[0.08em] text-subtle";
const link = "font-semibold text-foreground underline-offset-4 hover:text-brand hover:underline";

export default async function ContactPage() {
  const { bundle } = await getCurrentBundle();
  if (!bundle) return null;
  const p = bundle.profile;
  const { t } = await getDictionary(p.default_language);
  return (
    <PageShell>
      <PageTitle eyebrow={t.site.eyebrow} title={t.contact.title} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="contact-details" className={card}>
          <h2 id="contact-details" className="font-display text-2xl font-semibold">{pharmacyName(p)}</h2>
          <div className="mt-5 space-y-5">
            <div className={row}>
              <MapPin aria-hidden className={icon} />
              <div>
                <p className={label}>{t.contact.address}</p>
                <address className="mt-1 text-[15px] leading-relaxed not-italic">
                  {p.legal_name}
                  <br />
                  {formatAddress(p)}
                  <br />
                  {p.district}, {p.state} – {p.pin_code}
                </address>
              </div>
            </div>
            <div className={row}>
              <Phone aria-hidden className={icon} />
              <div className="space-y-1">
                <p className={label}>{t.contact.phone}</p>
                {p.phone ? <p><a className={`${link} tabular text-[15px]`} href={telHref(p.phone)}>{p.phone}</a></p> : <p className="text-muted-foreground">{t.common.notAvailable}</p>}
                {p.alternate_phone ? (
                  <p className="text-sm text-muted-foreground">
                    {t.site.premises.alternatePhone}: <a className={`${link} tabular`} href={telHref(p.alternate_phone)}>{p.alternate_phone}</a>
                  </p>
                ) : null}
              </div>
            </div>
            <div className={row}>
              <Mail aria-hidden className={icon} />
              <div>
                <p className={label}>{t.contact.email}</p>
                {p.email ? <a className={`${link} break-all text-[15px]`} href={`mailto:${p.email}`}>{p.email}</a> : <p className="text-muted-foreground">{t.common.notAvailable}</p>}
              </div>
            </div>
          </div>
          <div className="mt-6 border-t border-border pt-5">
            {p.is_demo ? (
              <p className="text-sm text-muted-foreground">{t.site.premises.directionsDemo}</p>
            ) : (
              <a href={directionsUrl(p)} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline" })}>
                {t.contact.directions}
                <ExternalLink aria-hidden />
              </a>
            )}
          </div>
        </section>
        <section aria-labelledby="contact-hours" className={card}>
          <h2 id="contact-hours" className="flex items-center gap-2 text-[17px] font-semibold">
            <Clock3 aria-hidden className="size-[18px] text-brand" />
            {t.contact.hours}
          </h2>
          <div className="mt-4">
            <BusinessHours hours={p.business_hours} note={p.hours_note} t={t} />
          </div>
        </section>
      </div>
    </PageShell>
  );
}

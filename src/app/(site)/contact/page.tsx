import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { PageTitle, formatAddress } from "@/components/site/bits";
import { BusinessHours } from "@/components/site/hours";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getDictionary } from "@/lib/i18n";
import { getCurrentBundle } from "@/lib/public-data";

export const metadata: Metadata = { title: "Contact" };

/** Directions link built from the address; no paid Maps API is used. */
function directionsUrl(p: { maps_url: string | null; legal_name: string; address_line1: string; city: string; district: string; state: string; pin_code: string }) {
  if (p.maps_url) return p.maps_url;
  const q = [p.legal_name, p.address_line1, p.city, p.district, p.state, p.pin_code].join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

export default async function ContactPage() {
  const { bundle } = await getCurrentBundle();
  if (!bundle) return null;
  const p = bundle.profile;
  const { t } = await getDictionary(p.default_language);
  return (
    <>
      <PageTitle title={t.contact.title} />
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>{t.contact.address}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <address className="not-italic text-sm leading-relaxed">
              <strong>{p.legal_name}</strong>
              <br />
              {formatAddress(p)}
              <br />
              {p.district}, {p.state} – {p.pin_code}
            </address>
            <a href={directionsUrl(p)} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline" })}>
              {t.contact.directions}
              <ExternalLink aria-hidden />
            </a>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>{t.contact.phone} / {t.contact.email}</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            {p.phone ? <p><span className="text-muted-foreground">{t.contact.phone}: </span><a className="font-semibold text-brand underline" href={`tel:${p.phone.replace(/[^0-9+]/g, "")}`}>{p.phone}</a></p> : null}
            {p.alternate_phone ? <p><span className="text-muted-foreground">{t.contact.phone}: </span><a className="font-semibold text-brand underline" href={`tel:${p.alternate_phone.replace(/[^0-9+]/g, "")}`}>{p.alternate_phone}</a></p> : null}
            {p.email ? <p className="break-all"><span className="text-muted-foreground">{t.contact.email}: </span><a className="font-semibold text-brand underline" href={`mailto:${p.email}`}>{p.email}</a></p> : null}
            {!p.phone && !p.email ? <p className="text-muted-foreground">{t.common.notAvailable}</p> : null}
          </CardContent>
        </Card>
        <Card className="md:col-span-2">
          <CardHeader><CardTitle>{t.contact.hours}</CardTitle></CardHeader>
          <CardContent>
            <BusinessHours hours={p.business_hours} note={p.hours_note} t={t} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}

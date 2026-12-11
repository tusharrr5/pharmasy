import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CalendarCheck2, Clock3, FileText, Mail, MapPin, Navigation, Phone, Pill, Printer, ScrollText, UserRound } from "lucide-react";
import heroDefault from "@/assets/hero/pharmacy-interior.webp";
import { PharmacistPhoto, directionsUrl, formatAddress } from "@/components/site/bits";
import { BusinessHours } from "@/components/site/hours";
import { InventoryCards, MedicineCell, type Column, type RegisterContext } from "@/components/site/inventory-view";
import { pharmacyName, telHref } from "@/components/site/site-header";
import { AvailabilityStatus, FreshnessBadge, OverdueNotice } from "@/components/site/stock-status";
import { Badge } from "@/components/ui/badge";
import { formatDateIST, formatDateTimeIST } from "@/lib/dates";
import type { Locale } from "@/lib/i18n";
import type { Dictionary } from "@/lib/i18n/en";
import { formatNumber } from "@/lib/i18n/format";
import { publicStorageUrl } from "@/lib/supabase/public";
import type { PublicInventoryRow, PublicLicence, PublicPharmacist, PublicPharmacyProfile } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";

const card = "rounded-xl border border-border bg-card shadow-[var(--shadow-card)]";
const arrowLink =
  "group inline-flex min-h-11 items-center gap-1.5 rounded-lg text-sm font-semibold text-brand underline-offset-4 transition-colors duration-200 hover:text-brand-deep hover:underline";

function ArrowIcon() {
  return <ArrowRight aria-hidden className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />;
}

/* ------------------------------------------------------------------------------------------ */
/* A. Editorial hero                                                                           */
/* ------------------------------------------------------------------------------------------ */

export function PharmacyHero({ profile, t, locale }: { profile: PublicPharmacyProfile; t: Dictionary; locale: Locale }) {
  const custom = publicStorageUrl("public-assets", profile.hero_image_path);
  const name = pharmacyName(profile);
  const image = custom ? (
    <Image src={custom} alt={t.site.heroAlt} fill unoptimized loading="eager" fetchPriority="high" sizes="(min-width: 1024px) 45vw, 100vw" className="object-cover" />
  ) : (
    <Image src={heroDefault} alt={t.site.heroAlt} fill loading="eager" fetchPriority="high" sizes="(min-width: 1024px) 45vw, 100vw" placeholder="blur" className="object-cover" />
  );
  const caption = custom ? null : (
    <span className="absolute right-3 bottom-3 rounded-full bg-card/90 px-2.5 py-1 text-[11px] font-medium text-muted-foreground shadow-sm backdrop-blur-sm">
      {t.site.illustrative}
    </span>
  );

  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden border-b border-border bg-gradient-to-br from-ivory via-brand-tint/70 to-brand-tint">
      <div className="container-site relative grid lg:min-h-[340px] lg:grid-cols-[57fr_43fr]">
        <div className="relative z-10 flex flex-col justify-center gap-3 py-9 sm:py-11 lg:py-8 lg:pr-12">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-2">{t.site.eyebrow}</p>
          <p className="text-sm font-medium text-muted-foreground">
            <span data-testid="pharmacy-name" className="text-foreground">{name}</span>
            <span aria-hidden> · </span>
            {profile.city}, {profile.state}
          </p>
          <h1 id="hero-title" className="font-display max-w-[40rem] text-[31px] leading-[1.12] font-semibold text-brand-deep sm:text-[38px] lg:text-[44px] xl:text-[48px]">
            {t.site.heroTitle}
          </h1>
          <p className="max-w-[42rem] text-[15px] leading-relaxed text-muted-foreground sm:text-base">{t.site.heroBody}</p>
          <div className="mt-1 inline-flex w-fit items-center gap-2.5 rounded-full border border-border bg-card/90 py-1.5 pr-4 pl-1.5 text-sm shadow-[var(--shadow-card)]">
            <span className="flex size-7 items-center justify-center rounded-full bg-brand-tint text-brand">
              <CalendarCheck2 aria-hidden className="size-4" />
            </span>
            {profile.stock_last_confirmed_at ? (
              <span>
                <span className="text-muted-foreground">{t.site.lastReviewed}: </span>
                <time dateTime={profile.stock_last_confirmed_at} className="tabular font-semibold text-foreground" data-testid="stock-confirmed-at">
                  {formatDateTimeIST(profile.stock_last_confirmed_at, locale)}
                </time>
              </span>
            ) : (
              <span className="font-medium text-muted-foreground" data-testid="stock-never">{t.site.notYetPublished}</span>
            )}
          </div>
        </div>
        {/* Phones and tablets: image below the text */}
        <div className="relative mb-8 h-52 overflow-hidden rounded-xl border border-border sm:h-64 lg:hidden">
          {image}
          {caption}
        </div>
      </div>
      {/* Desktop: full-bleed image on the right with a softly curved, blended edge */}
      <div
        className="absolute inset-y-0 right-0 hidden w-[43%] lg:block"
        style={{ clipPath: "ellipse(100% 140% at 100% 50%)" }}
      >
        {image}
        <div aria-hidden className="absolute inset-y-0 left-0 w-1/4 bg-gradient-to-r from-brand-tint/80 to-transparent" />
        {caption}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------------------------------ */
/* B. Information summary                                                                      */
/* ------------------------------------------------------------------------------------------ */

export function InformationSummaryCard({
  href,
  icon,
  label,
  value,
  note,
  testId,
  children,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  note?: React.ReactNode;
  testId?: string;
  children?: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(card, "group relative flex h-full flex-row items-start gap-4 p-4 transition-colors duration-200 hover:border-brand/40 sm:flex-col sm:p-6")}
      data-testid={testId}
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-tint text-brand">{icon}</span>
      <ArrowRight aria-hidden className="absolute top-4 right-4 size-4 text-subtle transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-brand sm:top-6 sm:right-6" />
      <div className="min-w-0 space-y-1 pr-6 sm:pr-0">
        <p className="text-[13px] font-medium text-muted-foreground">{label}</p>
        <p className="tabular text-[22px] leading-tight font-semibold text-foreground sm:text-[26px]">{value}</p>
        {note ? <div className="text-[13px] leading-snug text-muted-foreground">{note}</div> : null}
      </div>
      {children}
    </Link>
  );
}

export function InformationSummary({
  profile,
  licences,
  pharmacists,
  t,
  locale,
}: {
  profile: PublicPharmacyProfile;
  licences: PublicLicence[];
  pharmacists: PublicPharmacist[];
  t: Dictionary;
  locale: Locale;
}) {
  const reviewed = profile.stock_last_confirmed_at;
  return (
    <section aria-label={t.site.footer.publicInfo} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <InformationSummaryCard href="/licence" icon={<FileText aria-hidden className="size-5" />} label={t.site.summary.licences} value={formatNumber(licences.length, locale)} note={t.site.summary.licencesNote} />
      <InformationSummaryCard href="/pharmacist" icon={<UserRound aria-hidden className="size-5" />} label={t.site.summary.pharmacists} value={formatNumber(pharmacists.length, locale)} note={t.site.summary.pharmacistsNote} />
      <InformationSummaryCard href="/stock" icon={<Pill aria-hidden className="size-5" />} label={t.site.summary.medicines} value={formatNumber(profile.stock_record_count, locale)} note={t.site.summary.medicinesNote} />
      <InformationSummaryCard
        href="/stock"
        icon={<CalendarCheck2 aria-hidden className="size-5" />}
        label={t.site.summary.lastReview}
        value={reviewed ? formatDateIST(reviewed, locale) : t.site.summary.notReviewed}
        note={
          reviewed ? (
            <span className="block space-y-2" data-testid="stock-status">
              <FreshnessBadge profile={profile} t={t} />
              {profile.stock_last_confirmation_kind === "reconfirmation" ? <span className="block">{t.stockStatus.reconfirmedNote}</span> : null}
            </span>
          ) : null
        }
      />
    </section>
  );
}

/* ------------------------------------------------------------------------------------------ */
/* C. Stock preview + licensed premises                                                        */
/* ------------------------------------------------------------------------------------------ */

/** Compact homepage preview: medicine (with strength/pack), batch, expiry, quantity, MRP, availability. */
export function MedicineStockPreview({ rows, columns, ctx }: { rows: PublicInventoryRow[]; columns: Column[]; ctx: RegisterContext }) {
  const { t } = ctx;
  const keep = new Set(["batch", "expiry", "qty", "mrp"]);
  const has = (f: string) => ctx.fields.includes(f);
  const extra = (r: PublicInventoryRow) => [has("strength") && r.strength, has("pack_size") && r.pack_size].filter(Boolean).join(" · ");
  const previewCols: Column[] = columns.filter((c) => keep.has(c.key));
  const withDetails: Column[] = [
    ...(has("strength") || has("pack_size")
      ? [{ key: "sp", label: [has("strength") && t.stock.strength, has("pack_size") && t.stock.pack].filter(Boolean).join(" · "), render: (r: PublicInventoryRow) => extra(r), mobile: "main" as const }]
      : []),
    ...previewCols,
  ];
  return (
    <section aria-labelledby="stock-preview-title" className={cn(card, "overflow-hidden")}>
      <div className="flex flex-col gap-3 border-b border-border p-5 sm:flex-row sm:items-end sm:justify-between sm:p-6">
        <div className="space-y-1">
          <h2 id="stock-preview-title" className="font-display text-2xl font-semibold text-foreground">{t.site.preview.title}</h2>
          <p className="text-sm text-muted-foreground">{t.site.preview.body}</p>
        </div>
        <Link href="/stock" className={cn(arrowLink, "shrink-0")} data-testid="view-stock">
          {t.site.preview.viewAll}
          <ArrowIcon />
        </Link>
      </div>
      {rows.length === 0 ? (
        <p className="p-6 text-sm text-muted-foreground">{t.site.preview.empty}</p>
      ) : (
        <>
          <div className="hidden md:block">
            <PreviewTable rows={rows} columns={previewCols} ctx={ctx} extra={extra} />
          </div>
          <div className="md:hidden [&>ul]:space-y-0 [&>ul]:divide-y [&>ul]:divide-border [&>ul>li]:rounded-none [&>ul>li]:border-0 [&>ul>li]:px-5 [&>ul>li]:shadow-none">
            <InventoryCards rows={rows} columns={withDetails} ctx={ctx} />
          </div>
        </>
      )}
    </section>
  );
}

/** Desktop preview table: the medicine cell carries strength · pack on its second line. */
function PreviewTable({ rows, columns, ctx, extra }: { rows: PublicInventoryRow[]; columns: Column[]; ctx: RegisterContext; extra: (r: PublicInventoryRow) => string }) {
  const { t } = ctx;
  return (
    <div role="region" aria-label={t.site.preview.title} tabIndex={0} className="overflow-x-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">{t.site.preview.title}</caption>
        <thead className="bg-ivory text-left text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">
          <tr>
            <th scope="col" className="px-6 py-3 font-semibold">{t.stock.medicine}</th>
            {columns.map((c) => (
              <th key={c.key} scope="col" className={cn("px-4 py-3 font-semibold whitespace-nowrap", c.numeric && "text-right")}>{c.label}</th>
            ))}
            <th scope="col" className="px-6 py-3 font-semibold whitespace-nowrap">{t.stock.availability}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((r) => (
            <tr key={r.id} className="align-top transition-colors duration-150 hover:bg-brand-tint/50" data-testid="preview-row">
              <th scope="row" className="px-6 py-3.5 text-left font-normal"><MedicineCell r={r} ctx={{ ...ctx, fields: ctx.fields.filter((f) => f === "generic_name") }} extra={extra(r)} /></th>
              {columns.map((c) => (
                <td key={c.key} className={cn("px-4 py-3.5", c.numeric && "tabular text-right whitespace-nowrap", c.className)}>
                  {c.render(r) || <span className="text-muted-foreground" aria-label={t.common.notAvailable}>—</span>}
                </td>
              ))}
              <td className="px-6 py-3.5 whitespace-nowrap"><AvailabilityStatus value={r.availability} t={t} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function LicensedPremisesCard({ profile, t }: { profile: PublicPharmacyProfile; t: Dictionary }) {
  const name = pharmacyName(profile);
  const row = "flex items-start gap-3";
  const icon = "mt-0.5 size-4 shrink-0 text-brand";
  return (
    <section aria-labelledby="premises-title" className={cn(card, "flex flex-col p-5 sm:p-6")}>
      <h2 id="premises-title" className="font-display text-2xl font-semibold text-foreground">{t.site.premises.title}</h2>
      <div className="mt-4 space-y-4 text-sm">
        <div className={row}>
          <MapPin aria-hidden className={icon} />
          <address className="not-italic leading-relaxed text-foreground" data-testid="home-address">
            <span className="font-semibold">{name}</span>
            <br />
            {formatAddress(profile)}
            <br />
            {profile.district}, {profile.state} – {profile.pin_code}
          </address>
        </div>
        {profile.phone ? (
          <div className={row}>
            <Phone aria-hidden className={icon} />
            <a href={telHref(profile.phone)} className="tabular font-medium text-foreground underline-offset-4 hover:text-brand hover:underline">{profile.phone}</a>
          </div>
        ) : null}
        {profile.email ? (
          <div className={row}>
            <Mail aria-hidden className={icon} />
            <a href={`mailto:${profile.email}`} className="break-all font-medium text-foreground underline-offset-4 hover:text-brand hover:underline">{profile.email}</a>
          </div>
        ) : null}
      </div>
      <div className="mt-5 border-t border-border pt-5">
        <p className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-subtle">
          <Clock3 aria-hidden className="size-4" />
          {t.site.premises.hours}
        </p>
        <BusinessHours hours={profile.business_hours} note={profile.hours_note} t={t} />
      </div>
      <div className="mt-auto pt-5">
        {profile.is_demo ? (
          <p className="text-xs text-muted-foreground">{t.site.premises.directionsDemo}</p>
        ) : (
          <a
            href={directionsUrl(profile)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-border bg-card px-4 text-sm font-semibold text-brand transition-colors duration-200 hover:border-brand/40 hover:bg-brand-tint"
          >
            <Navigation aria-hidden className="size-4" />
            {t.site.premises.directions}
          </a>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------------------------------ */
/* D. Credentials                                                                              */
/* ------------------------------------------------------------------------------------------ */

export function Credentials({ licences, pharmacists, t, locale }: { licences: PublicLicence[]; pharmacists: PublicPharmacist[]; t: Dictionary; locale: Locale }) {
  return (
    <section aria-labelledby="credentials-title" className="space-y-5">
      <div className="space-y-1">
        <h2 id="credentials-title" className="font-display text-[26px] font-semibold text-foreground">{t.site.credentials.title}</h2>
        <p className="text-sm text-muted-foreground">{t.site.credentials.body}</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className={cn(card, "flex flex-col p-5 sm:p-6")}>
          <h3 className="flex items-center gap-2 text-[17px] font-semibold"><FileText aria-hidden className="size-4 text-brand" />{t.site.summary.licences}</h3>
          {licences.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">{t.home.noLicence}</p>
          ) : (
            <ul className="mt-2 divide-y divide-border" data-testid="home-licences">
              {licences.map((l) => {
                const status = (t.licence.statuses as Record<string, string>)[l.status] ?? l.status;
                return (
                  <li key={l.id} className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                    <div className="min-w-0">
                      <p className="tabular text-[15px] font-semibold tracking-wide break-all text-foreground">{l.licence_number}</p>
                      <p className="text-[13px] text-muted-foreground">{[l.licence_type, `${t.home.holder}: ${l.holder_name}`].filter(Boolean).join(" · ")}</p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2 text-[13px] text-muted-foreground sm:flex-col sm:items-end sm:gap-1">
                      <Badge variant="neutral" title={t.site.licence.statusNote}>{status}</Badge>
                      {l.valid_until ? <span className="tabular">{t.site.credentials.validUntil} {formatDateIST(l.valid_until, locale)}</span> : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <Link href="/licence" className={cn(arrowLink, "mt-auto pt-3")}>{t.site.credentials.allLicences}<ArrowIcon /></Link>
        </div>
        <div className={cn(card, "flex flex-col p-5 sm:p-6")}>
          <h3 className="flex items-center gap-2 text-[17px] font-semibold"><UserRound aria-hidden className="size-4 text-brand" />{t.site.summary.pharmacists}</h3>
          {pharmacists.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">{t.home.noPharmacist}</p>
          ) : (
            <ul className="mt-2 divide-y divide-border" data-testid="home-pharmacists">
              {pharmacists.slice(0, 3).map((p) => (
                <li key={p.id} className="flex items-center gap-4 py-3.5">
                  <PharmacistPhoto path={p.photo_path} alt={`${p.full_name}`} size={52} />
                  <div className="min-w-0 text-sm">
                    <p className="flex flex-wrap items-center gap-2 text-[15px] font-semibold text-foreground">
                      {p.full_name}
                      {p.is_primary ? <Badge>{t.pharmacist.primary}</Badge> : null}
                    </p>
                    <p className="text-[13px] text-muted-foreground">
                      {t.home.registrationNo}: <span className="tabular font-medium tracking-wide text-foreground">{p.registration_number}</span>
                    </p>
                    {p.qualification ? <p className="text-[13px] text-muted-foreground">{p.qualification}</p> : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <Link href="/pharmacist" className={cn(arrowLink, "mt-auto pt-3")}>{t.site.credentials.allPharmacists}<ArrowIcon /></Link>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------------------------------ */
/* E. Disclosures                                                                              */
/* ------------------------------------------------------------------------------------------ */

export function DisclosureCallout({ t }: { t: Dictionary }) {
  return (
    <section aria-labelledby="disclosure-callout" className="flex flex-col gap-4 rounded-xl border border-brand/15 bg-brand-tint p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
      <div className="flex items-start gap-4">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-card text-brand"><ScrollText aria-hidden className="size-5" /></span>
        <div className="space-y-1">
          <h2 id="disclosure-callout" className="font-display text-[22px] font-semibold text-brand-deep">{t.site.disclosures.title}</h2>
          <p className="max-w-2xl text-sm text-muted-foreground">{t.site.disclosures.body}</p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        <Link href="/disclosure" className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-semibold text-brand-foreground transition-colors duration-200 hover:bg-brand-deep">
          {t.site.disclosures.view}
          <ArrowRight aria-hidden className="size-4" />
        </Link>
        <Link href="/disclosure" className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-card px-4 text-sm font-semibold text-foreground transition-colors duration-200 hover:bg-muted">
          <Printer aria-hidden className="size-4" />
          {t.site.disclosures.printable}
        </Link>
      </div>
    </section>
  );
}

export { OverdueNotice };

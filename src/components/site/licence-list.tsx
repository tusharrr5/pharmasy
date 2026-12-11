import { Download, FileCheck2, FileX2 } from "lucide-react";
import { DefinitionGrid, EmptyState, formatAddress } from "@/components/site/bits";
import { Badge } from "@/components/ui/badge";
import { formatDateIST } from "@/lib/dates";
import type { Locale } from "@/lib/i18n";
import type { Dictionary } from "@/lib/i18n/en";
import type { PublicLicence, PublicPharmacyProfile } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";

const STATUS_VARIANT: Record<string, "success" | "warning" | "danger" | "neutral"> = {
  active: "success",
  renewal_applied: "warning",
  expired: "danger",
  suspended: "danger",
  cancelled: "danger",
  superseded: "neutral",
};

/**
 * Document-style licence record. Every field is shown; missing values read "Not provided"
 * rather than being hidden. The status is the one the pharmacy entered — not a verification.
 */
export function LicenceCard({ l, profile, t, locale, compact = false }: { l: PublicLicence; profile?: PublicPharmacyProfile; t: Dictionary; locale: Locale; compact?: boolean }) {
  const na = t.common.notAvailable;
  const status = (t.licence.statuses as Record<string, string>)[l.status] ?? l.status;
  return (
    <article className="print-break-avoid overflow-hidden rounded-xl border border-border bg-card shadow-[var(--shadow-card)]" data-testid="licence-card">
      <header className="flex flex-col gap-3 border-b border-border bg-ivory px-5 py-4 sm:flex-row sm:items-start sm:justify-between sm:px-6">
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-2">{t.licence.number}</p>
          <h2 className="tabular text-xl font-semibold tracking-[0.04em] break-all text-foreground sm:text-[22px]">{l.licence_number}</h2>
        </div>
        <div className="flex shrink-0 flex-col items-start gap-1 sm:items-end">
          <Badge variant={STATUS_VARIANT[l.status] ?? "neutral"} dot>{status}</Badge>
          <span className="text-[11px] text-subtle">{t.site.licence.statusNote}</span>
        </div>
      </header>
      <div className="space-y-5 px-5 py-5 sm:px-6">
        <DefinitionGrid
          className={cn(compact ? "sm:grid-cols-2" : "sm:grid-cols-2 xl:grid-cols-3")}
          items={[
            { label: t.licence.type, value: l.licence_type || na, muted: !l.licence_type },
            { label: t.licence.holder, value: l.holder_name, testId: "licence-holder" },
            { label: t.licence.authority, value: l.licensing_authority || na, muted: !l.licensing_authority },
            { label: t.licence.issueDate, value: formatDateIST(l.issue_date, locale) || na, muted: !l.issue_date },
            { label: t.licence.validUntil, value: formatDateIST(l.valid_until, locale) || na, muted: !l.valid_until },
            ...(l.retention_details ? [{ label: t.licence.retention, value: l.retention_details, wide: true }] : []),
            ...(profile ? [{ label: t.site.licence.premises, value: `${formatAddress(profile)}, ${profile.district}, ${profile.state} – ${profile.pin_code}`, wide: true }] : []),
          ]}
        />
        <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
          {l.document_id ? (
            <>
              <p className="flex items-center gap-2 text-sm text-foreground">
                <FileCheck2 aria-hidden className="size-4 text-brand" />
                {t.site.licence.documentLabel}
              </p>
              <a
                href={`/documents/${l.document_id}`}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-card px-4 text-sm font-semibold text-brand transition-colors duration-200 hover:border-brand/40 hover:bg-brand-tint no-print"
                rel="nofollow"
              >
                <Download aria-hidden className="size-4" />
                {t.licence.downloadDocument}
              </a>
            </>
          ) : (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <FileX2 aria-hidden className="size-4" />
              {t.site.licence.noDocument}
            </p>
          )}
        </div>
      </div>
    </article>
  );
}

export function LicenceCards({ licences, profile, t, locale, compact }: { licences: PublicLicence[]; profile?: PublicPharmacyProfile; t: Dictionary; locale: Locale; compact?: boolean }) {
  if (licences.length === 0) return <EmptyState title={t.licence.none} />;
  return (
    <div className={cn("grid gap-5", compact && "lg:grid-cols-2")} data-testid="licence-list">
      {licences.map((l) => (
        <LicenceCard key={l.id} l={l} profile={profile} t={t} locale={locale} compact={compact} />
      ))}
    </div>
  );
}

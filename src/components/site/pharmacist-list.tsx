import { BadgeCheck } from "lucide-react";
import { DefinitionGrid, EmptyState, PharmacistPhoto } from "@/components/site/bits";
import { Badge } from "@/components/ui/badge";
import { formatDateIST } from "@/lib/dates";
import type { Locale } from "@/lib/i18n";
import type { Dictionary } from "@/lib/i18n/en";
import { fmt } from "@/lib/i18n/format";
import type { PublicPharmacist } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";

/** Credential profile: consistent 4:5 portrait, then the published credentials. Missing values are stated. */
export function PharmacistProfile({ p, t, locale, compact = false }: { p: PublicPharmacist; t: Dictionary; locale: Locale; compact?: boolean }) {
  const na = t.common.notAvailable;
  return (
    <article className="print-break-avoid flex flex-col gap-5 rounded-xl border border-border bg-card p-5 shadow-[var(--shadow-card)] sm:flex-row sm:p-6" data-testid="pharmacist-card">
      <PharmacistPhoto path={p.photo_path} alt={fmt(t.pharmacist.photoOf, { name: p.full_name })} size={compact ? 104 : 128} />
      <div className="min-w-0 flex-1 space-y-4">
        <div className="space-y-1.5">
          {p.is_primary ? (
            <Badge className="gap-1"><BadgeCheck aria-hidden className="size-3.5" />{t.pharmacist.primary}</Badge>
          ) : null}
          <h2 className="font-display text-[22px] leading-tight font-semibold text-foreground">{p.full_name}</h2>
        </div>
        <DefinitionGrid
          className={cn(compact ? "sm:grid-cols-2" : "sm:grid-cols-2")}
          items={[
            { label: t.pharmacist.registration, value: <span className="tabular tracking-wide">{p.registration_number}</span>, testId: "pharmacist-registration" },
            { label: t.pharmacist.council, value: p.council_name || na, muted: !p.council_name },
            { label: t.pharmacist.qualification, value: p.qualification || na, muted: !p.qualification },
            { label: t.pharmacist.photoDate, value: p.photo_taken_on ? formatDateIST(p.photo_taken_on, locale) : p.photo_path ? na : t.pharmacist.noPhoto, muted: !p.photo_taken_on },
          ]}
        />
      </div>
    </article>
  );
}

export function PharmacistCards({ pharmacists, t, locale, compact }: { pharmacists: PublicPharmacist[]; t: Dictionary; locale: Locale; compact?: boolean }) {
  if (pharmacists.length === 0) return <EmptyState title={t.pharmacist.none} />;
  return (
    <div className="grid gap-5 xl:grid-cols-2" data-testid="pharmacist-list">
      {pharmacists.map((p) => (
        <PharmacistProfile key={p.id} p={p} t={t} locale={locale} compact={compact} />
      ))}
    </div>
  );
}

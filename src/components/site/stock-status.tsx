import { AlertTriangle, CalendarCheck2, CheckCircle2, Clock, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatDateTimeIST, stockFreshness, type ExpiryStatus as ExpiryStatusValue } from "@/lib/dates";
import type { Locale } from "@/lib/i18n";
import type { Dictionary } from "@/lib/i18n/en";
import { fmt } from "@/lib/i18n/format";
import type { PublicInventoryRow, PublicPharmacyProfile } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";

/** Freshness of the public list, from the pharmacy's own update interval. Never "up to date" by default. */
export function FreshnessBadge({ profile, t }: { profile: PublicPharmacyProfile; t: Dictionary }) {
  const f = stockFreshness(profile.stock_last_confirmed_at, profile.update_interval_days);
  if (f.status === "never") return null;
  if (f.status === "overdue") {
    return (
      <Badge variant="danger" data-testid="stock-freshness" data-status="overdue">
        <AlertTriangle aria-hidden className="size-3.5" />
        {fmt(t.stockStatus.overdue, { days: profile.update_interval_days })}
      </Badge>
    );
  }
  if (f.status === "due") {
    return (
      <Badge variant="warning" data-testid="stock-freshness" data-status="due">
        <Clock aria-hidden className="size-3.5" />
        {t.stockStatus.due}
      </Badge>
    );
  }
  return (
    <Badge variant="success" data-testid="stock-freshness" data-status="current">
      <CheckCircle2 aria-hidden className="size-3.5" />
      {t.stockStatus.current}
    </Badge>
  );
}

export function OverdueNotice({ profile, t }: { profile: PublicPharmacyProfile; t: Dictionary }) {
  const f = stockFreshness(profile.stock_last_confirmed_at, profile.update_interval_days);
  if (f.status !== "overdue") return null;
  return (
    <p role="note" className="flex items-start gap-2 rounded-xl border border-danger/20 bg-danger-soft px-4 py-3 text-sm text-danger">
      <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
      {fmt(t.stockStatus.overdueNotice, { days: profile.update_interval_days })}
    </p>
  );
}

/**
 * Publication information: when the list was last reviewed/confirmed and, separately,
 * when the data itself last changed. Both timestamps come from the published snapshot.
 */
export function StockStatus({ profile, t, locale, compact = false }: { profile: PublicPharmacyProfile; t: Dictionary; locale: Locale; compact?: boolean }) {
  if (!profile.stock_last_confirmed_at) {
    return <p className="text-sm text-muted-foreground" data-testid="stock-never">{t.stockStatus.never}</p>;
  }
  const reconfirmed = profile.stock_last_confirmation_kind === "reconfirmation";
  return (
    <div className="space-y-3" data-testid="stock-status">
      <div className="grid gap-x-8 gap-y-3 sm:grid-cols-[auto_auto_1fr] sm:items-center">
        <div className="flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-tint text-brand"><CalendarCheck2 aria-hidden className="size-5" /></span>
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.08em] text-subtle">{t.stockStatus.lastConfirmed}</p>
            <p className="tabular text-[15px] font-semibold text-foreground" data-testid="stock-confirmed-at">
              <time dateTime={profile.stock_last_confirmed_at}>{formatDateTimeIST(profile.stock_last_confirmed_at, locale)}</time>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 sm:border-l sm:border-border sm:pl-8">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground"><RefreshCw aria-hidden className="size-5" /></span>
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.08em] text-subtle">{t.stockStatus.lastPublished}</p>
            <p className="tabular text-[15px] font-semibold text-foreground">
              {profile.stock_data_published_at ? (
                <time dateTime={profile.stock_data_published_at}>{formatDateTimeIST(profile.stock_data_published_at, locale)}</time>
              ) : (
                t.common.notAvailable
              )}
            </p>
          </div>
        </div>
        <div className="sm:justify-self-end">
          <FreshnessBadge profile={profile} t={t} />
        </div>
      </div>
      {reconfirmed && !compact ? <p className="text-sm text-muted-foreground">{t.stockStatus.reconfirmedNote}</p> : null}
      {!compact ? <OverdueNotice profile={profile} t={t} /> : null}
    </div>
  );
}

const AVAILABILITY_VARIANT: Record<PublicInventoryRow["availability"], "success" | "warning" | "danger" | "neutral"> = {
  in_stock: "success",
  low_stock: "warning",
  out_of_stock: "danger",
  expired: "danger",
  unknown: "neutral",
};

/** Stock availability (quantity-based). Expired stock is always "not for sale", never available. */
export function AvailabilityStatus({ value, t }: { value: PublicInventoryRow["availability"]; t: Dictionary }) {
  return (
    <Badge variant={AVAILABILITY_VARIANT[value]} data-availability={value} dot>
      {t.availability[value]}
    </Badge>
  );
}

/** Expiry status of a batch — a separate concept from availability. */
export function ExpiryStatus({ value, t, className }: { value: ExpiryStatusValue; t: Dictionary; className?: string }) {
  if (value === "valid") return null; // the date itself is shown; only exceptions get a label
  const variant = value === "expired" ? "danger" : value === "near" ? "warning" : "neutral";
  return (
    <Badge variant={variant} data-expiry={value} className={cn("font-medium", className)}>
      {t.site.expiry[value]}
    </Badge>
  );
}

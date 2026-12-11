import { ChevronDown } from "lucide-react";
import { AvailabilityStatus, ExpiryStatus } from "@/components/site/stock-status";
import { expiryStatus, formatExpiry } from "@/lib/dates";
import type { Locale } from "@/lib/i18n";
import type { Dictionary } from "@/lib/i18n/en";
import { formatPaise } from "@/lib/money";
import type { PublicInventoryRow } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";

export type Column = {
  key: string;
  label: string;
  render: (r: PublicInventoryRow) => React.ReactNode;
  numeric?: boolean;
  /** Mobile cards: "main" fields are always visible, "more" go into the expandable details. */
  mobile: "main" | "more";
  className?: string;
};

export type RegisterContext = { fields: string[]; t: Dictionary; locale: Locale; nearDays: number };

const nf = (locale: Locale) => new Intl.NumberFormat(locale === "hi" ? "hi-IN" : "en-IN", { maximumFractionDigits: 3 });

/** Quantity as published; an unpublished/unknown quantity is blank (never 0). */
export function formatQuantity(r: PublicInventoryRow, locale: Locale): string {
  if (r.quantity === null || r.quantity === undefined || r.quantity === "") return "";
  return `${nf(locale).format(Number(r.quantity))}${r.stock_unit ? ` ${r.stock_unit}` : ""}`;
}

export function ExpiryCell({ r, ctx }: { r: PublicInventoryRow; ctx: RegisterContext }) {
  const text = formatExpiry(r.expiry_date, ctx.locale);
  const status = expiryStatus(r.expiry_date, ctx.nearDays);
  if (!text) return <ExpiryStatus value="none" t={ctx.t} />;
  return (
    <span className="flex flex-col items-start gap-1">
      <span className="tabular">{text}</span>
      <ExpiryStatus value={status} t={ctx.t} />
    </span>
  );
}

/** Medicine name with generic and brand names (when published) in one structured cell. */
export function MedicineCell({ r, ctx, extra }: { r: PublicInventoryRow; ctx: RegisterContext; extra?: string | null }) {
  const has = (f: string) => ctx.fields.includes(f);
  const secondary = [has("generic_name") && r.generic_name, has("brand_name") && r.brand_name ? `${ctx.t.stock.brand}: ${r.brand_name}` : null].filter(Boolean);
  return (
    <span className="block min-w-0">
      <span className="block font-semibold leading-snug text-foreground">{r.medicine_name}</span>
      {secondary.length > 0 ? <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">{secondary.join(" · ")}</span> : null}
      {extra ? <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">{extra}</span> : null}
    </span>
  );
}

/** Register columns derived from the pharmacy's public-field configuration (medicine and availability are always shown). */
export function registerColumns(ctx: RegisterContext): Column[] {
  const { fields, t, locale } = ctx;
  const has = (f: string) => fields.includes(f);
  const cols: Column[] = [];
  if (has("manufacturer")) cols.push({ key: "mfr", label: t.stock.manufacturer, render: (r) => r.manufacturer, mobile: "more", className: "min-w-[9rem]" });
  if (has("strength") || has("dosage_form")) {
    const label = has("strength") && has("dosage_form") ? t.site.register.strengthForm : has("strength") ? t.stock.strength : t.stock.form;
    cols.push({
      key: "strength",
      label,
      render: (r) => [has("strength") && r.strength, has("dosage_form") && r.dosage_form].filter(Boolean).join(" · "),
      mobile: "main",
      className: "min-w-[8rem]",
    });
  }
  if (has("pack_size")) cols.push({ key: "pack", label: t.stock.pack, render: (r) => r.pack_size, mobile: "main" });
  if (has("batch_number")) cols.push({ key: "batch", label: t.stock.batch, render: (r) => r.batch_number && <span className="tabular tracking-wide">{r.batch_number}</span>, mobile: "more" });
  if (has("expiry_date")) cols.push({ key: "expiry", label: t.stock.expiry, render: (r) => <ExpiryCell r={r} ctx={ctx} />, mobile: "main", className: "whitespace-nowrap" });
  if (has("quantity")) cols.push({ key: "qty", label: t.stock.quantity, render: (r) => formatQuantity(r, locale), numeric: true, mobile: "main" });
  if (has("mrp")) cols.push({ key: "mrp", label: t.stock.mrp, render: (r) => formatPaise(r.mrp_paise), numeric: true, mobile: "main" });
  return cols;
}

/** Kept for callers that only need the column list. */
export function stockColumns(fields: string[], t: Dictionary, locale: Locale, nearDays = 60): Column[] {
  return registerColumns({ fields, t, locale, nearDays });
}

const dash = (t: Dictionary) => <span className="text-muted-foreground" aria-label={t.common.notAvailable}>—</span>;

export function InventoryTable({ rows, columns, ctx, label }: { rows: PublicInventoryRow[]; columns: Column[]; ctx: RegisterContext; label?: string }) {
  const { t } = ctx;
  return (
    <div
      role="region"
      aria-label={label ?? t.stock.title}
      tabIndex={0}
      className="hidden overflow-x-auto rounded-xl border border-border bg-card shadow-[var(--shadow-card)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:block print:block print:overflow-visible print:shadow-none"
      data-testid="stock-table"
    >
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">{label ?? t.stock.title}</caption>
        <thead className="border-b border-border bg-ivory text-left text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">
          <tr>
            <th scope="col" className="min-w-[14rem] px-4 py-3 font-semibold">{t.stock.medicine}</th>
            {columns.map((c) => (
              <th key={c.key} scope="col" className={cn("px-4 py-3 font-semibold whitespace-nowrap", c.numeric && "text-right")}>{c.label}</th>
            ))}
            <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">{t.stock.availability}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((r) => (
            <tr key={r.id} className="align-top transition-colors duration-150 hover:bg-brand-tint/50" data-testid="stock-row">
              <th scope="row" className="px-4 py-3.5 text-left font-normal">
                <MedicineCell r={r} ctx={ctx} />
              </th>
              {columns.map((c) => (
                <td key={c.key} className={cn("px-4 py-3.5 text-foreground", c.numeric && "tabular text-right whitespace-nowrap", c.className)}>
                  {c.render(r) || dash(t)}
                </td>
              ))}
              <td className="px-4 py-3.5 whitespace-nowrap"><AvailabilityStatus value={r.availability} t={t} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Phone layout: key facts visible, secondary fields in an accessible disclosure (<details>). */
export function InventoryCards({ rows, columns, ctx }: { rows: PublicInventoryRow[]; columns: Column[]; ctx: RegisterContext }) {
  const { t } = ctx;
  const main = columns.filter((c) => c.mobile === "main");
  const more = columns.filter((c) => c.mobile === "more");
  return (
    <ul className="space-y-3 md:hidden print:hidden" data-testid="stock-cards">
      {rows.map((r) => {
        const extra = more.map((c) => ({ c, v: c.render(r) })).filter((x) => x.v);
        return (
          <li key={r.id} className="rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-card)]" data-testid="stock-card">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 text-[15px]">
                <MedicineCell r={r} ctx={ctx} />
              </div>
              <div className="shrink-0"><AvailabilityStatus value={r.availability} t={t} /></div>
            </div>
            {main.length > 0 ? (
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-border pt-3 text-sm">
                {main.map((c) => (
                  <div key={c.key} className="min-w-0">
                    <dt className="text-xs text-subtle">{c.label}</dt>
                    <dd className={cn("mt-0.5 break-words font-medium text-foreground", c.numeric && "tabular")}>{c.render(r) || dash(t)}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            {extra.length > 0 ? (
              <details className="group mt-3 border-t border-border pt-2">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-medium text-brand [&::-webkit-details-marker]:hidden">
                  {t.site.register.moreDetails}
                  <ChevronDown aria-hidden className="size-4 transition-transform duration-200 group-open:rotate-180" />
                </summary>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 pb-1 text-sm">
                  {extra.map(({ c, v }) => (
                    <div key={c.key} className="min-w-0">
                      <dt className="text-xs text-subtle">{c.label}</dt>
                      <dd className="mt-0.5 break-words font-medium text-foreground">{v}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

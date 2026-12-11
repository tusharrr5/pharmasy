import { AvailabilityBadge } from "@/components/site/availability-badge";
import { formatExpiry } from "@/lib/dates";
import type { Locale } from "@/lib/i18n";
import type { Dictionary } from "@/lib/i18n/en";
import { formatPaise } from "@/lib/money";
import type { PublicInventoryRow } from "@/lib/supabase/types";

export type Column = {
  key: string;
  label: string;
  render: (r: PublicInventoryRow) => React.ReactNode;
  numeric?: boolean;
};

function qty(r: PublicInventoryRow, locale: Locale): string {
  if (r.quantity === null || r.quantity === undefined) return "";
  const n = Number(r.quantity);
  return `${new Intl.NumberFormat(locale === "hi" ? "hi-IN" : "en-IN", { maximumFractionDigits: 3 }).format(n)}${r.stock_unit ? ` ${r.stock_unit}` : ""}`;
}

/** Build stock-list columns from the pharmacy's public field configuration. */
export function stockColumns(fields: string[], t: Dictionary, locale: Locale): Column[] {
  const has = (f: string) => fields.includes(f);
  const cols: Column[] = [];
  if (has("generic_name")) cols.push({ key: "generic", label: t.stock.generic, render: (r) => r.generic_name });
  if (has("brand_name")) cols.push({ key: "brand", label: t.stock.brand, render: (r) => r.brand_name });
  if (has("manufacturer")) cols.push({ key: "mfr", label: t.stock.manufacturer, render: (r) => r.manufacturer });
  if (has("strength")) cols.push({ key: "strength", label: t.stock.strength, render: (r) => r.strength });
  if (has("dosage_form")) cols.push({ key: "form", label: t.stock.form, render: (r) => r.dosage_form });
  if (has("pack_size")) cols.push({ key: "pack", label: t.stock.pack, render: (r) => r.pack_size });
  if (has("batch_number")) cols.push({ key: "batch", label: t.stock.batch, render: (r) => r.batch_number && <span className="font-mono">{r.batch_number}</span> });
  if (has("expiry_date")) cols.push({ key: "expiry", label: t.stock.expiry, render: (r) => formatExpiry(r.expiry_date, locale) });
  if (has("quantity")) cols.push({ key: "qty", label: t.stock.quantity, render: (r) => qty(r, locale), numeric: true });
  if (has("mrp")) cols.push({ key: "mrp", label: t.stock.mrp, render: (r) => formatPaise(r.mrp_paise), numeric: true });
  return cols;
}

export function InventoryTable({ rows, columns, t }: { rows: PublicInventoryRow[]; columns: Column[]; t: Dictionary }) {
  return (
    <div role="region" aria-label={t.stock.title} tabIndex={0} className="hidden overflow-x-auto rounded-xl border border-border bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:block print:block" data-testid="stock-table">
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">{t.stock.title}</caption>
        <thead className="bg-muted text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          <tr>
            <th scope="col" className="px-3 py-2.5">{t.stock.medicine}</th>
            {columns.map((c) => (
              <th key={c.key} scope="col" className={`px-3 py-2.5 ${c.numeric ? "text-right" : ""}`}>{c.label}</th>
            ))}
            <th scope="col" className="px-3 py-2.5">{t.stock.availability}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((r) => (
            <tr key={r.id} className="align-top" data-testid="stock-row">
              <th scope="row" className="px-3 py-2.5 text-left font-semibold">{r.medicine_name}</th>
              {columns.map((c) => (
                <td key={c.key} className={`px-3 py-2.5 ${c.numeric ? "text-right tabular-nums" : ""}`}>{c.render(r) || <span className="text-muted-foreground">—</span>}</td>
              ))}
              <td className="px-3 py-2.5"><AvailabilityBadge value={r.availability} t={t} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function InventoryCards({ rows, columns, t }: { rows: PublicInventoryRow[]; columns: Column[]; t: Dictionary }) {
  return (
    <ul className="space-y-3 md:hidden print:hidden" data-testid="stock-cards">
      {rows.map((r) => (
        <li key={r.id} className="rounded-xl border border-border bg-card p-4" data-testid="stock-card">
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-base font-semibold leading-snug">{r.medicine_name}</h2>
            <AvailabilityBadge value={r.availability} t={t} />
          </div>
          <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
            {columns.map((c) => {
              const v = c.render(r);
              if (!v) return null;
              return (
                <div key={c.key} className="min-w-0">
                  <dt className="text-xs text-muted-foreground">{c.label}</dt>
                  <dd className="break-words font-medium">{v}</dd>
                </div>
              );
            })}
          </dl>
        </li>
      ))}
    </ul>
  );
}

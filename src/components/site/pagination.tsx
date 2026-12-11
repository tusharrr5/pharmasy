import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Dictionary } from "@/lib/i18n/en";
import { fmt, formatNumber } from "@/lib/i18n/format";
import { cn } from "@/lib/utils";

export function Pagination({
  basePath,
  params,
  page,
  pageSize,
  total,
  t,
  locale,
}: {
  basePath: string;
  params: Record<string, string | undefined>;
  page: number;
  pageSize: number;
  total: number;
  t: Dictionary;
  locale: "en" | "hi";
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (p: number) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) sp.set(k, v);
    if (p > 1) sp.set("page", String(p));
    const qs = sp.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const linkCls = "inline-flex min-h-11 items-center gap-1 rounded-lg border border-border bg-card px-3.5 text-sm font-semibold transition-colors duration-200 hover:border-input hover:bg-muted";
  return (
    <nav aria-label={t.site.register.pagination} className="flex flex-col items-center justify-between gap-3 sm:flex-row no-print">
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {fmt(t.common.showing, { from: formatNumber(from, locale), to: formatNumber(to, locale), total: formatNumber(total, locale) })}
      </p>
      <div className="flex items-center gap-2">
        {page > 1 ? (
          <Link className={linkCls} href={href(page - 1)} rel="prev">
            <ChevronLeft aria-hidden className="size-4" />
            {t.common.previous}
          </Link>
        ) : (
          <span className={cn(linkCls, "pointer-events-none opacity-50")} aria-disabled="true">
            <ChevronLeft aria-hidden className="size-4" />
            {t.common.previous}
          </span>
        )}
        <span className="px-2 text-sm text-muted-foreground tabular-nums">{fmt(t.common.page, { page, pages })}</span>
        {page < pages ? (
          <Link className={linkCls} href={href(page + 1)} rel="next">
            {t.common.next}
            <ChevronRight aria-hidden className="size-4" />
          </Link>
        ) : (
          <span className={cn(linkCls, "pointer-events-none opacity-50")} aria-disabled="true">
            {t.common.next}
            <ChevronRight aria-hidden className="size-4" />
          </span>
        )}
      </div>
    </nav>
  );
}

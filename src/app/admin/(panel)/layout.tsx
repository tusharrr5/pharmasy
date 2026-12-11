import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, LogOut } from "lucide-react";
import { logout } from "@/app/admin/actions";
import { AdminNav } from "@/components/admin/admin-nav";
import { LanguageSwitcher } from "@/components/site/language-switcher";
import { Badge } from "@/components/ui/badge";
import { requireAdmin } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";
import { currentPath } from "@/lib/request";
import { brandStyle } from "@/lib/utils";

export const metadata: Metadata = { title: "Pharmacy dashboard", robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireAdmin();
  const { t, locale } = await getDictionary();
  const path = await currentPath();
  const name = ctx.pharmacy.display_name || ctx.pharmacy.legal_name;
  return (
    <div style={brandStyle(ctx.pharmacy.brand_primary, ctx.pharmacy.brand_secondary)} className="min-h-dvh bg-background" lang={locale}>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-card focus:p-3">
        {t.common.skipToContent}
      </a>
      {ctx.pharmacy.is_demo ? (
        <div role="note" className="bg-warning-soft px-4 py-1.5 text-center text-xs font-semibold text-warning">{t.common.demoBanner}</div>
      ) : null}
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-base font-bold" data-testid="admin-pharmacy-name">{name}</p>
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              {ctx.displayName}
              <Badge variant="neutral">{t.admin.role[ctx.role]}</Badge>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/" target="_blank" className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-semibold hover:bg-muted">
              <ExternalLink aria-hidden className="size-4" />
              <span className="hidden sm:inline">{t.admin.viewWebsite}</span>
            </Link>
            <LanguageSwitcher locale={locale} t={t} next={path} />
            <form action={logout}>
              <button type="submit" className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-semibold hover:bg-muted" data-testid="logout">
                <LogOut aria-hidden className="size-4" />
                <span className="hidden sm:inline">{t.admin.logout}</span>
              </button>
            </form>
          </div>
        </div>
        <div className="mx-auto max-w-7xl px-2 lg:hidden">
          <AdminNav t={t} role={ctx.role} path={path} variant="bar" />
        </div>
      </header>
      <div className="mx-auto flex max-w-7xl gap-6 px-4 py-6">
        <aside className="hidden w-56 shrink-0 lg:block">
          <AdminNav t={t} role={ctx.role} path={path} variant="sidebar" />
        </aside>
        <main id="main" className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}

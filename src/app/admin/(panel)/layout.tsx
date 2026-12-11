import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, Info, LogOut } from "lucide-react";
import { logout } from "@/app/admin/actions";
import { AdminNav } from "@/components/admin/admin-nav";
import { LogoMark } from "@/components/site/image-fallback";
import { LanguageSwitcher } from "@/components/site/language-switcher";
import { Badge } from "@/components/ui/badge";
import { requireAdmin } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";
import { currentPath } from "@/lib/request";
import { publicStorageUrl } from "@/lib/supabase/public";
import { brandStyle } from "@/lib/utils";

export const metadata: Metadata = { title: "Pharmacy dashboard", robots: { index: false, follow: false } };

const ghostBtn =
  "inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-sm font-semibold text-foreground transition-colors duration-200 hover:border-input hover:bg-muted";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireAdmin();
  const { t, locale } = await getDictionary();
  const path = await currentPath();
  const name = ctx.pharmacy.display_name || ctx.pharmacy.legal_name;
  const logo = publicStorageUrl("public-assets", ctx.pharmacy.logo_path);
  return (
    <div style={brandStyle(ctx.pharmacy.brand_primary, ctx.pharmacy.brand_secondary)} className="min-h-dvh bg-background lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)]" lang={locale}>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-card focus:p-3 focus:shadow-[var(--shadow-raised)]">
        {t.common.skipToContent}
      </a>

      {/* Sidebar (desktop) */}
      <aside className="hidden bg-brand-deep text-white lg:block">
        <div className="sticky top-0 flex h-dvh flex-col gap-6 overflow-y-auto px-4 py-6">
          <Link href="/admin" className="flex items-center gap-3 rounded-lg px-2">
            <LogoMark src={logo} name={name} size={40} className="ring-1 ring-white/15" />
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">{name}</span>
              <span className="block text-xs text-white/60">{t.admin.title}</span>
            </span>
          </Link>
          <AdminNav labels={t.admin.nav} title={t.admin.title} role={ctx.role} variant="sidebar" />
          <div className="mt-auto rounded-xl bg-white/6 p-3 text-xs leading-relaxed text-white/65">{t.site.footer.disclaimer}</div>
        </div>
      </aside>

      <div className="min-w-0">
        {ctx.pharmacy.is_demo ? (
          <p role="note" className="flex items-center justify-center gap-2 border-b border-[#f1e2bd] bg-[#fdf8ec] px-4 py-2 text-center text-[13px] font-medium text-warning">
            <Info aria-hidden className="size-4 shrink-0" />
            {t.common.demoBanner}
          </p>
        ) : null}
        <header className="z-20 border-b lg:sticky lg:top-0 border-border bg-card/95 backdrop-blur-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-10">
            <div className="flex min-w-0 items-center gap-3">
              <span className="lg:hidden"><LogoMark src={logo} name={name} size={36} /></span>
              <div className="min-w-0">
                <p className="truncate text-[15px] font-semibold text-foreground" data-testid="admin-pharmacy-name">{name}</p>
                <p className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span className="truncate">{ctx.displayName}</span>
                  <Badge variant="neutral">{t.admin.role[ctx.role]}</Badge>
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Link href="/" target="_blank" className={ghostBtn}>
                <ExternalLink aria-hidden className="size-4" />
                <span className="hidden sm:inline">{t.admin.viewWebsite}</span>
              </Link>
              <LanguageSwitcher locale={locale} t={t} next={path} />
              <form action={logout}>
                <button type="submit" className={ghostBtn} data-testid="logout">
                  <LogOut aria-hidden className="size-4" />
                  <span className="hidden sm:inline">{t.admin.logout}</span>
                </button>
              </form>
            </div>
          </div>
          <div className="px-3 sm:px-5 lg:hidden">
            <AdminNav labels={t.admin.nav} title={t.admin.title} role={ctx.role} variant="bar" />
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-[72rem] px-4 py-6 sm:px-6 sm:py-8 lg:px-10 lg:py-10">{children}</main>
      </div>
    </div>
  );
}

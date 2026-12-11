import Image from "next/image";
import Link from "next/link";
import { LanguageSwitcher } from "@/components/site/language-switcher";
import type { Locale } from "@/lib/i18n";
import type { Dictionary } from "@/lib/i18n/en";
import { publicStorageUrl } from "@/lib/supabase/public";
import type { PublicPharmacyProfile } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";

export function siteNav(profile: PublicPharmacyProfile, t: Dictionary) {
  const items = [
    { href: "/", label: t.nav.home },
    { href: "/licence", label: t.nav.licence },
    { href: "/pharmacist", label: t.nav.pharmacist },
    { href: "/stock", label: t.nav.stock },
  ];
  if (profile.show_price_list || profile.pharmacy_type === "hospital") items.push({ href: "/price-list", label: t.nav.priceList });
  items.push({ href: "/disclosure", label: t.nav.disclosure }, { href: "/contact", label: t.nav.contact });
  return items;
}

export function SiteHeader({ profile, t, locale, path }: { profile: PublicPharmacyProfile; t: Dictionary; locale: Locale; path: string }) {
  const logo = publicStorageUrl("public-assets", profile.logo_path);
  const name = profile.display_name || profile.legal_name;
  const current = path.split("?")[0] ?? "/";
  return (
    <header className="border-b border-border bg-card no-print">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="flex min-w-0 items-center gap-3 rounded-lg">
          {logo ? (
            <Image src={logo} alt="" width={44} height={44} unoptimized className="size-11 shrink-0 rounded-lg border border-border object-contain" />
          ) : (
            <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-brand text-lg font-bold text-brand-foreground">
              {name.slice(0, 1)}
            </span>
          )}
          <span className="min-w-0">
            <span className="block truncate text-base font-bold leading-tight text-foreground sm:text-lg">{name}</span>
            <span className="block truncate text-xs text-muted-foreground">
              {profile.city}, {profile.district} · {t.pharmacyType[profile.pharmacy_type]}
            </span>
          </span>
        </Link>
        <LanguageSwitcher locale={locale} t={t} next={path} />
      </div>
      <nav aria-label={t.nav.menu} className="mx-auto max-w-6xl px-2">
        <ul className="flex gap-1 overflow-x-auto pb-2 [scrollbar-width:thin]">
          {siteNav(profile, t).map((item) => {
            const active = item.href === "/" ? current === "/" : current.startsWith(item.href);
            return (
              <li key={item.href} className="shrink-0">
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-medium",
                    active ? "bg-brand-soft text-brand" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </header>
  );
}

export function SiteFooter({ profile, t }: { profile: PublicPharmacyProfile; t: Dictionary }) {
  return (
    <footer className="mt-12 border-t border-border bg-card no-print">
      <div className="mx-auto grid max-w-6xl gap-4 px-4 py-6 text-sm text-muted-foreground sm:grid-cols-2">
        <div className="space-y-1">
          <p className="font-semibold text-foreground">{profile.legal_name}</p>
          <p>
            {[profile.address_line1, profile.address_line2, profile.locality, profile.city].filter(Boolean).join(", ")}
            <br />
            {profile.district}, {profile.state} – {profile.pin_code}
          </p>
        </div>
        <div className="space-y-2 sm:text-right">
          <ul className="flex flex-wrap gap-x-4 gap-y-1 sm:justify-end">
            <li><Link className="underline underline-offset-2 hover:no-underline" href="/disclosure">{t.nav.disclosure}</Link></li>
            <li><Link className="underline underline-offset-2 hover:no-underline" href="/privacy">{t.nav.privacy}</Link></li>
            <li><Link className="underline underline-offset-2 hover:no-underline" href="/admin" prefetch={false}>{t.nav.admin}</Link></li>
          </ul>
          <p className="text-xs">{t.common.notOfficial}</p>
        </div>
      </div>
    </footer>
  );
}

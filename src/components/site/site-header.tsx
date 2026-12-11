import Link from "next/link";
import { Info, Mail, MapPin, Phone } from "lucide-react";
import { formatAddress } from "@/components/site/bits";
import { LogoMark } from "@/components/site/image-fallback";
import { LanguageSwitcher } from "@/components/site/language-switcher";
import { DesktopNav, MobileMenu, type NavItem } from "@/components/site/nav";
import type { Locale } from "@/lib/i18n";
import type { Dictionary } from "@/lib/i18n/en";
import { publicStorageUrl } from "@/lib/supabase/public";
import type { PublicPharmacyProfile } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";

export const hasPriceList = (p: PublicPharmacyProfile) => p.show_price_list || p.pharmacy_type === "hospital";

/** Public navigation. Contact is rendered separately as the header's call-to-action. */
export function siteNav(profile: PublicPharmacyProfile, t: Dictionary): NavItem[] {
  const items: NavItem[] = [
    { href: "/", label: t.nav.home },
    { href: "/licence", label: t.nav.licence },
    { href: "/pharmacist", label: t.nav.pharmacist },
    { href: "/stock", label: t.nav.stock },
  ];
  if (hasPriceList(profile)) items.push({ href: "/price-list", label: t.nav.priceList });
  items.push({ href: "/disclosure", label: t.nav.disclosure });
  return items;
}

export const pharmacyName = (p: PublicPharmacyProfile) => p.display_name || p.legal_name;
export const telHref = (phone: string) => `tel:${phone.replace(/[^0-9+]/g, "")}`;

/** Slim notice shown only for pharmacies flagged as demonstrations. */
export function DemoNotice({ t }: { t: Dictionary }) {
  return (
    <div role="note" className="border-b border-warning/15 bg-[#fdf8ec] text-warning" data-testid="demo-banner">
      <p className="container-site flex items-start justify-center gap-2 py-2 text-center text-[13px] font-medium leading-snug sm:items-center">
        <Info aria-hidden className="mt-0.5 size-4 shrink-0 sm:mt-0" />
        <span>{t.common.demoBanner}</span>
      </p>
    </div>
  );
}

export function SiteHeader({ profile, t, locale, path }: { profile: PublicPharmacyProfile; t: Dictionary; locale: Locale; path: string }) {
  const name = pharmacyName(profile);
  const items = siteNav(profile, t);
  const contact = { href: "/contact", label: t.site.contactButton };
  return (
    <header className="relative z-30 border-b border-border bg-card/95 backdrop-blur-sm no-print">
      <div className="container-site flex min-h-[72px] flex-wrap items-center gap-x-3 gap-y-1 py-2.5 sm:flex-nowrap lg:gap-x-6">
        <Link href="/" className="group flex min-w-0 flex-1 items-center gap-3 rounded-lg xl:flex-none">
          <LogoMark src={publicStorageUrl("public-assets", profile.logo_path)} name={name} size={44} />
          <span className="min-w-0">
            <span className="block truncate text-[15px] font-semibold leading-tight text-foreground sm:text-base lg:max-w-[16rem] xl:max-w-[22rem]">{name}</span>
            <span className="block truncate text-xs text-muted-foreground lg:max-w-[16rem] xl:max-w-[22rem]">
              {t.pharmacyType[profile.pharmacy_type]} · {profile.city}, {profile.state}
            </span>
          </span>
        </Link>

        <div className="hidden flex-1 justify-center xl:flex">
          <DesktopNav items={items} label={t.nav.menu} />
        </div>

        {/* One selector: beside the actions from 640px, on its own slim row on phones so the brand never truncates to nothing. */}
        <LanguageSwitcher locale={locale} t={t} next={path} className="order-last flex w-full justify-end pb-1 sm:order-none sm:w-auto sm:pb-0" />
        <div className="flex shrink-0 items-center gap-2">
          <Link
            href="/contact"
            className="hidden min-h-11 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-semibold text-brand-foreground transition-colors duration-200 hover:bg-brand-deep lg:inline-flex"
          >
            <Phone aria-hidden className="size-4" />
            {t.site.contactButton}
          </Link>
          <MobileMenu items={items} label={t.nav.menu} openLabel={t.site.openMenu} closeLabel={t.site.closeMenu} contact={contact} />
        </div>
      </div>
    </header>
  );
}

export function SiteFooter({ profile, t }: { profile: PublicPharmacyProfile; t: Dictionary }) {
  const name = pharmacyName(profile);
  const links = siteNav(profile, t).concat({ href: "/contact", label: t.nav.contact }, { href: "/privacy", label: t.nav.privacy });
  const linkClass = "rounded text-white/80 underline-offset-4 transition-colors duration-200 hover:text-white hover:underline";
  return (
    <footer className="mt-16 bg-brand-deep text-white no-print">
      <div className="container-site grid gap-10 py-12 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr]">
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <LogoMark src={publicStorageUrl("public-assets", profile.logo_path)} name={name} size={40} className="border-white/20 bg-white" />
            <p className="font-display text-xl font-semibold leading-tight">{name}</p>
          </div>
          <p className="max-w-sm text-sm leading-relaxed text-white/75">
            {formatAddress(profile)}, {profile.district}, {profile.state} – {profile.pin_code}
          </p>
        </div>
        <nav aria-label={t.site.footer.publicInfo}>
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-white/60">{t.site.footer.publicInfo}</h2>
          <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            {links.map((l) => (
              <li key={l.href}><Link className={linkClass} href={l.href}>{l.label}</Link></li>
            ))}
          </ul>
        </nav>
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-white/60">{t.site.footer.contact}</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {profile.phone ? (
              <li className="flex items-center gap-2"><Phone aria-hidden className="size-4 text-white/60" /><a className={linkClass} href={telHref(profile.phone)}>{profile.phone}</a></li>
            ) : null}
            {profile.email ? (
              <li className="flex items-center gap-2 break-all"><Mail aria-hidden className="size-4 shrink-0 text-white/60" /><a className={linkClass} href={`mailto:${profile.email}`}>{profile.email}</a></li>
            ) : null}
            <li className="flex items-start gap-2"><MapPin aria-hidden className="mt-0.5 size-4 shrink-0 text-white/60" /><span className="text-white/80">{profile.city}, {profile.district}</span></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="container-site flex flex-col gap-3 py-5 text-xs leading-relaxed text-white/70 md:flex-row md:items-start md:justify-between">
          <div className="max-w-3xl space-y-1">
            <p>{t.site.footer.disclaimer}</p>
            <p>{t.common.notOfficial}</p>
          </div>
          <Link href="/admin" prefetch={false} className={cn(linkClass, "shrink-0 text-white/70")}>{t.nav.admin}</Link>
        </div>
      </div>
    </footer>
  );
}

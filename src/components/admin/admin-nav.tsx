import Link from "next/link";
import { Activity, KeyRound, ClipboardCheck, FileText, LayoutDashboard, Package, QrCode, Settings, SlidersHorizontal, Upload, UserRound } from "lucide-react";
import type { Dictionary } from "@/lib/i18n/en";
import type { MemberRole } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";

export function adminNavItems(t: Dictionary, role: MemberRole) {
  const manage = role === "owner" || role === "manager";
  return [
    { href: "/admin", label: t.admin.nav.overview, icon: LayoutDashboard, show: true },
    { href: "/admin/publish", label: t.admin.nav.publish, icon: ClipboardCheck, show: true },
    { href: "/admin/inventory", label: t.admin.nav.inventory, icon: Package, show: true },
    { href: "/admin/import", label: t.admin.nav.import, icon: Upload, show: manage },
    { href: "/admin/licences", label: t.admin.nav.licences, icon: FileText, show: manage },
    { href: "/admin/pharmacists", label: t.admin.nav.pharmacists, icon: UserRound, show: manage },
    { href: "/admin/settings", label: t.admin.nav.settings, icon: Settings, show: manage },
    { href: "/admin/disclosure", label: t.admin.nav.disclosure, icon: SlidersHorizontal, show: manage },
    { href: "/admin/qr", label: t.admin.nav.qr, icon: QrCode, show: true },
    { href: "/admin/activity", label: t.admin.nav.activity, icon: Activity, show: manage },
    { href: "/admin/account", label: t.admin.nav.account, icon: KeyRound, show: true },
  ].filter((i) => i.show);
}

export function AdminNav({ t, role, path, variant }: { t: Dictionary; role: MemberRole; path: string; variant: "sidebar" | "bar" }) {
  const items = adminNavItems(t, role);
  const current = path.split("?")[0] ?? "/admin";
  return (
    <nav aria-label={t.admin.title}>
      <ul className={cn(variant === "sidebar" ? "space-y-1" : "flex gap-1 overflow-x-auto pb-1")}>
        {items.map((item) => {
          const active = item.href === "/admin" ? current === "/admin" : current.startsWith(item.href);
          const Icon = item.icon;
          return (
            <li key={item.href} className="shrink-0">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium",
                  active ? "bg-brand text-brand-foreground" : "text-foreground hover:bg-muted",
                )}
              >
                <Icon aria-hidden className="size-4 shrink-0" />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

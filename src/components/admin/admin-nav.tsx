"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, KeyRound, ClipboardCheck, FileText, LayoutDashboard, Package, QrCode, Settings, SlidersHorizontal, Upload, UserRound } from "lucide-react";
import type { Dictionary } from "@/lib/i18n/en";
import type { MemberRole } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";

type NavLabels = Dictionary["admin"]["nav"];

export function adminNavItems(labels: NavLabels, role: MemberRole) {
  const manage = role === "owner" || role === "manager";
  return [
    { href: "/admin", label: labels.overview, icon: LayoutDashboard, show: true },
    { href: "/admin/publish", label: labels.publish, icon: ClipboardCheck, show: true },
    { href: "/admin/inventory", label: labels.inventory, icon: Package, show: true },
    { href: "/admin/import", label: labels.import, icon: Upload, show: manage },
    { href: "/admin/licences", label: labels.licences, icon: FileText, show: manage },
    { href: "/admin/pharmacists", label: labels.pharmacists, icon: UserRound, show: manage },
    { href: "/admin/settings", label: labels.settings, icon: Settings, show: manage },
    { href: "/admin/disclosure", label: labels.disclosure, icon: SlidersHorizontal, show: manage },
    { href: "/admin/qr", label: labels.qr, icon: QrCode, show: true },
    { href: "/admin/activity", label: labels.activity, icon: Activity, show: manage },
    { href: "/admin/account", label: labels.account, icon: KeyRound, show: true },
  ].filter((i) => i.show);
}

/** Active state comes from the live route (layouts do not re-render on client navigation). */
export function AdminNav({ labels, title, role, variant }: { labels: NavLabels; title: string; role: MemberRole; variant: "sidebar" | "bar" }) {
  const current = usePathname() ?? "/admin";
  const items = adminNavItems(labels, role);
  const sidebar = variant === "sidebar";
  return (
    <nav aria-label={title}>
      <ul className={cn(sidebar ? "space-y-0.5" : "flex gap-1 overflow-x-auto pb-2")}>
        {items.map((item) => {
          const active = item.href === "/admin" ? current === "/admin" : current === item.href || current.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <li key={item.href} className="shrink-0">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors duration-200",
                  sidebar
                    ? active
                      ? "bg-white/12 text-white shadow-[inset_3px_0_0_#DCEBE1]"
                      : "text-white/75 hover:bg-white/8 hover:text-white"
                    : active
                      ? "bg-brand text-brand-foreground"
                      : "text-foreground hover:bg-muted",
                )}
              >
                <Icon aria-hidden className="size-[18px] shrink-0" />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

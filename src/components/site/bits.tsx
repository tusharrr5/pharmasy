import Image from "next/image";
import { UserRound } from "lucide-react";
import { publicStorageUrl } from "@/lib/supabase/public";
import { cn } from "@/lib/utils";

export function PageTitle({ title, intro, actions }: { title: string; intro?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">{title}</h1>
        {intro ? <p className="max-w-3xl text-sm text-muted-foreground">{intro}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2 no-print">{actions}</div> : null}
    </div>
  );
}

export function DefinitionGrid({ items, className }: { items: Array<{ label: string; value: React.ReactNode; testId?: string }>; className?: string }) {
  return (
    <dl className={cn("grid gap-x-6 gap-y-3 sm:grid-cols-2", className)}>
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{item.label}</dt>
          <dd className="mt-0.5 break-words text-sm font-semibold text-foreground" data-testid={item.testId}>
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function PharmacistPhoto({ path, alt, size = 96 }: { path: string | null; alt: string; size?: number }) {
  const url = publicStorageUrl("public-assets", path);
  if (!url) {
    return (
      <span
        role="img"
        aria-label={alt}
        className="flex shrink-0 items-center justify-center rounded-xl border border-border bg-muted text-muted-foreground"
        style={{ width: size, height: Math.round(size * 1.25) }}
      >
        <UserRound aria-hidden className="size-8" />
      </span>
    );
  }
  return (
    <Image
      src={url}
      alt={alt}
      width={size}
      height={Math.round(size * 1.25)}
      unoptimized
      className="shrink-0 rounded-xl border border-border bg-muted object-cover"
      style={{ width: size, height: Math.round(size * 1.25) }}
    />
  );
}

export function formatAddress(p: { address_line1: string; address_line2: string | null; locality: string | null; city: string }): string {
  return [p.address_line1, p.address_line2, p.locality, p.city].filter(Boolean).join(", ");
}

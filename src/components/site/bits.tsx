import { Inbox } from "lucide-react";
import { Portrait } from "@/components/site/image-fallback";
import { publicStorageUrl } from "@/lib/supabase/public";
import { cn } from "@/lib/utils";

/** Standard width/spacing wrapper for inner public pages. */
export function PageShell({ children, className, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("container-site space-y-8 py-8 sm:py-10 lg:py-12", className)} {...rest}>
      {children}
    </div>
  );
}

/** Page heading: small eyebrow, editorial serif title, supporting text and actions. */
export function PageTitle({ title, intro, actions, eyebrow }: { title: string; intro?: string; actions?: React.ReactNode; eyebrow?: string }) {
  return (
    <div className="flex flex-col gap-5 border-b border-border pb-6 md:flex-row md:items-end md:justify-between">
      <div className="max-w-3xl space-y-2">
        {eyebrow ? <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-2">{eyebrow}</p> : null}
        <h1 className="font-display text-[30px] font-semibold leading-[1.15] text-foreground sm:text-[34px] lg:text-[38px]">{title}</h1>
        {intro ? <p className="text-[15px] leading-relaxed text-muted-foreground">{intro}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2 no-print">{actions}</div> : null}
    </div>
  );
}

/** Section heading used inside pages (serif, 24–28px). */
export function SectionHeading({ id, title, body, action, as: Tag = "h2" }: { id?: string; title: string; body?: string; action?: React.ReactNode; as?: "h2" | "h3" }) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-1">
        <Tag id={id} className="font-display text-2xl font-semibold leading-tight text-foreground lg:text-[26px]">{title}</Tag>
        {body ? <p className="text-sm leading-relaxed text-muted-foreground">{body}</p> : null}
      </div>
      {action ? <div className="shrink-0 no-print">{action}</div> : null}
    </div>
  );
}

/** Label/value grid. Values that are missing should be passed as the "Not provided" string. */
export function DefinitionGrid({
  items,
  className,
}: {
  items: Array<{ label: string; value: React.ReactNode; testId?: string; wide?: boolean; muted?: boolean }>;
  className?: string;
}) {
  return (
    <dl className={cn("grid gap-x-8 gap-y-4 sm:grid-cols-2", className)}>
      {items.map((item) => (
        <div key={item.label} className={cn("min-w-0", item.wide && "sm:col-span-2")}>
          <dt className="text-xs font-medium uppercase tracking-[0.08em] text-subtle">{item.label}</dt>
          <dd className={cn("mt-1 break-words text-[15px] font-medium", item.muted ? "text-muted-foreground" : "text-foreground")} data-testid={item.testId}>
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function EmptyState({ title, body, icon }: { title: string; body?: string; icon?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border bg-card px-6 py-10 text-center" role="status">
      <span className="flex size-11 items-center justify-center rounded-xl bg-brand-tint text-brand">{icon ?? <Inbox aria-hidden className="size-5" />}</span>
      <p className="text-[15px] font-semibold text-foreground">{title}</p>
      {body ? <p className="max-w-md text-sm text-muted-foreground">{body}</p> : null}
    </div>
  );
}

/** Pharmacist portrait from the public-assets bucket with a neutral fallback. */
export function PharmacistPhoto({ path, alt, size = 96 }: { path: string | null; alt: string; size?: number }) {
  return <Portrait src={publicStorageUrl("public-assets", path)} alt={alt} width={size} />;
}

export function formatAddress(p: { address_line1: string; address_line2: string | null; locality: string | null; city: string }): string {
  return [p.address_line1, p.address_line2, p.locality, p.city].filter(Boolean).join(", ");
}

/** Directions link built from the address; no paid Maps API is used. */
export function directionsUrl(p: { maps_url: string | null; legal_name: string; address_line1: string; city: string; district: string; state: string; pin_code: string }) {
  if (p.maps_url) return p.maps_url;
  const q = [p.legal_name, p.address_line1, p.city, p.district, p.state, p.pin_code].join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

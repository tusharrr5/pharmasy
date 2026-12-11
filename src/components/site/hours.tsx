import type { Dictionary } from "@/lib/i18n/en";
import type { BusinessHour } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";

type Group = { from: number; to: number; text: string; closed: boolean };

/** Monday-first order (0 = Sunday in the data). */
const order = (day: number) => (day + 6) % 7;

/**
 * Groups consecutive days (Monday → Sunday) that have identical published hours.
 * Days that are not published are left out rather than guessed.
 */
export function groupHours(hours: BusinessHour[], t: Dictionary): Group[] {
  const sorted = [...hours].sort((a, b) => order(a.day) - order(b.day));
  const groups: Group[] = [];
  for (const h of sorted) {
    const text = h.closed ? t.contact.closed : `${h.open} – ${h.close}`;
    const last = groups.at(-1);
    if (last && last.text === text && order(h.day) === order(last.to) + 1) last.to = h.day;
    else groups.push({ from: h.day, to: h.day, text, closed: h.closed });
  }
  return groups;
}

export function BusinessHours({ hours, note, t, className }: { hours: BusinessHour[]; note?: string | null; t: Dictionary; className?: string }) {
  if (!hours || hours.length === 0) return <p className="text-sm text-muted-foreground">{t.contact.noHours}</p>;
  const groups = groupHours(hours, t);
  return (
    <div className={cn("space-y-3", className)}>
      <dl className="divide-y divide-border text-sm" data-testid="business-hours">
        {groups.map((g) => (
          <div key={g.from} className="flex items-baseline justify-between gap-4 py-2 first:pt-0 last:pb-0">
            <dt className="font-medium text-foreground">
              {g.from === g.to ? t.contact.days[g.from] : `${t.contact.days[g.from]} – ${t.contact.days[g.to]}`}
            </dt>
            <dd className={cn("tabular text-right", g.closed ? "text-muted-foreground" : "font-medium text-foreground")}>{g.text}</dd>
          </div>
        ))}
      </dl>
      {note ? <p className="text-xs leading-relaxed text-muted-foreground">{note}</p> : null}
    </div>
  );
}

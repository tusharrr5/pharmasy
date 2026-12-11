import type { Dictionary } from "@/lib/i18n/en";
import type { BusinessHour } from "@/lib/supabase/types";

export function BusinessHours({ hours, note, t }: { hours: BusinessHour[]; note: string | null; t: Dictionary }) {
  if (!hours || hours.length === 0) return <p className="text-sm text-muted-foreground">{t.contact.noHours}</p>;
  const sorted = [...hours].sort((a, b) => ((a.day + 6) % 7) - ((b.day + 6) % 7));
  return (
    <div className="space-y-2">
      <table className="w-full max-w-sm text-sm">
        <tbody>
          {sorted.map((h) => (
            <tr key={h.day} className="border-b border-border last:border-0">
              <th scope="row" className="py-1.5 pr-4 text-left font-medium">{t.contact.days[h.day]}</th>
              <td className="py-1.5 text-right tabular-nums">{h.closed ? t.contact.closed : `${h.open} – ${h.close}`}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {note ? <p className="text-xs text-muted-foreground">{note}</p> : null}
    </div>
  );
}

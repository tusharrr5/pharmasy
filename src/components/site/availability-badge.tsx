import { Badge } from "@/components/ui/badge";
import type { Dictionary } from "@/lib/i18n/en";
import type { PublicInventoryRow } from "@/lib/supabase/types";

export function AvailabilityBadge({ value, t }: { value: PublicInventoryRow["availability"]; t: Dictionary }) {
  const variant = value === "in_stock" ? "success" : value === "low_stock" ? "warning" : value === "unknown" ? "neutral" : "danger";
  return (
    <Badge variant={variant} data-availability={value}>
      {t.availability[value]}
    </Badge>
  );
}

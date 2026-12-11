import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth";
import { formatDateTimeIST } from "@/lib/dates";
import { getDictionary } from "@/lib/i18n";
import { fmt } from "@/lib/i18n/format";

const PAGE = 50;
const HIDDEN_KEYS = new Set(["id", "pharmacy_id", "created_at", "updated_at", "created_by", "updated_by"]);

type Log = {
  id: string;
  actor_id: string | null;
  actor_role: string | null;
  action: string;
  entity_type: string;
  summary: string | null;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  created_at: string;
};

function changedFields(l: Log): string[] {
  if (!l.old_data || !l.new_data) return [];
  return Object.keys(l.new_data).filter((k) => !HIDDEN_KEYS.has(k) && JSON.stringify(l.old_data?.[k]) !== JSON.stringify(l.new_data?.[k]));
}

export default async function ActivityPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const ctx = await requireAdmin(["owner", "manager"]);
  const { t, locale } = await getDictionary();
  const page = Math.max(1, Math.min(10_000, Number.parseInt(sp.page ?? "1", 10) || 1));
  const { data, count } = await ctx.supabase
    .from("audit_logs")
    .select("id, actor_id, actor_role, action, entity_type, summary, old_data, new_data, created_at", { count: "exact" })
    .eq("pharmacy_id", ctx.pharmacy.id)
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE, page * PAGE - 1);
  const logs = (data ?? []) as Log[];
  const { data: team } = await ctx.supabase.from("pharmacy_users").select("user_id, display_name, role").eq("pharmacy_id", ctx.pharmacy.id);
  const names = new Map((team ?? []).map((m) => [m.user_id as string, (m.display_name as string | null) ?? (m.role as string)]));
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));
  const A = t.admin.activity;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-[28px] font-semibold leading-tight text-foreground sm:text-[32px]">{A.title}</h1>
        <p className="text-sm text-muted-foreground">{A.intro}</p>
      </div>
      <Card>
        <CardContent className="pt-3">
          {logs.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">{A.empty}</p>
          ) : (
            <Table label={A.title}>
              <THead>
                <TR>
                  <TH scope="col">{A.when}</TH>
                  <TH scope="col">{A.who}</TH>
                  <TH scope="col">{A.what}</TH>
                </TR>
              </THead>
              <TBody>
                {logs.map((l) => {
                  const changed = changedFields(l);
                  const who = l.actor_id ? (names.get(l.actor_id) ?? l.actor_role ?? "—") : l.actor_role === "service_role" || l.actor_role === "postgres" ? "System" : "—";
                  return (
                    <TR key={l.id}>
                      <TD className="whitespace-nowrap align-top text-xs">{formatDateTimeIST(l.created_at, locale)}</TD>
                      <TD className="align-top text-sm">{who}</TD>
                      <TD className="align-top text-sm">
                        <span className="font-mono text-xs">{l.action}</span>
                        {l.summary ? <span className="block">{l.summary}</span> : null}
                        {changed.length > 0 ? <span className="block text-xs text-muted-foreground">{changed.join(", ")}</span> : null}
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          )}
        </CardContent>
      </Card>
      {pages > 1 ? (
        <nav aria-label="Pagination" className="flex items-center justify-between text-sm">
          {page > 1 ? <Link className="text-brand underline" href={`/admin/activity?page=${page - 1}`}>{t.common.previous}</Link> : <span />}
          <span>{fmt(t.common.page, { page, pages })}</span>
          {page < pages ? <Link className="text-brand underline" href={`/admin/activity?page=${page + 1}`}>{t.common.next}</Link> : <span />}
        </nav>
      ) : null}
    </div>
  );
}

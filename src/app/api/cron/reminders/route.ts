import { NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { bearerAuthorised } from "@/lib/bearer";
import { formatDateTimeIST } from "@/lib/dates";
import { serverEnv } from "@/lib/env";
import { shouldSendReminder } from "@/lib/reminders";
import { serviceSupabase } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Scheduled job (e.g. Vercel Cron, daily). Emails pharmacies whose weekly stock
 * update is due or overdue. Uses the service role because there is no user
 * session; it reads only reminder settings and publication timestamps.
 */
export async function GET(req: Request) {
  const env = serverEnv();
  if (!bearerAuthorised(req, env.CRON_SECRET)) return new NextResponse("Unauthorised", { status: 401 });
  const smtpReady = Boolean(env.SMTP_HOST && env.SMTP_FROM);
  const transport = smtpReady
    ? nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT ?? 587,
        secure: (env.SMTP_PORT ?? 587) === 465,
        auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
      })
    : null;

  const db = serviceSupabase();
  const { data, error } = await db
    .from("reminder_settings")
    .select("pharmacy_id, enabled, update_interval_days, reminder_weekday, notify_emails, last_reminder_sent_at, pharmacies!inner(legal_name, display_name, is_published, is_demo, current_snapshot_id, website_url)")
    .eq("enabled", true);
  if (error) return NextResponse.json({ ok: false }, { status: 500 });

  const results: Array<{ pharmacy_id: string; sent: boolean; reason: string }> = [];
  const now = new Date();
  for (const r of data ?? []) {
    const p = r.pharmacies as unknown as { legal_name: string; display_name: string | null; is_published: boolean; is_demo: boolean; current_snapshot_id: string | null; website_url: string | null };
    if (p.is_demo) {
      results.push({ pharmacy_id: r.pharmacy_id as string, sent: false, reason: "demo" });
      continue;
    }
    let lastConfirmedAt: string | null = null;
    if (p.current_snapshot_id) {
      const s = await db.from("inventory_snapshots").select("published_at").eq("id", p.current_snapshot_id).maybeSingle();
      lastConfirmedAt = (s.data?.published_at as string | undefined) ?? null;
    }
    const decision = shouldSendReminder(
      {
        enabled: r.enabled as boolean,
        notifyEmails: (r.notify_emails as string[]) ?? [],
        intervalDays: r.update_interval_days as number,
        reminderWeekday: r.reminder_weekday as number,
        lastConfirmedAt,
        lastReminderSentAt: r.last_reminder_sent_at as string | null,
      },
      now,
    );
    if (!decision.send) {
      results.push({ pharmacy_id: r.pharmacy_id as string, sent: false, reason: decision.reason });
      continue;
    }
    if (!transport) {
      results.push({ pharmacy_id: r.pharmacy_id as string, sent: false, reason: "smtp not configured" });
      continue;
    }
    const name = p.display_name || p.legal_name;
    const admin = p.website_url ? `${p.website_url.replace(/\/+$/, "")}/admin/publish` : "your pharmacy dashboard (/admin/publish)";
    const last = lastConfirmedAt ? formatDateTimeIST(lastConfirmedAt, "en") : "never";
    const statusLine =
      decision.status === "overdue" ? "Your public stock list is OVERDUE for its update." :
      decision.status === "never" ? "Your stock list has not been published yet." :
      "Your weekly stock update is due.";
    try {
      await transport.sendMail({
        from: env.SMTP_FROM,
        to: (r.notify_emails as string[]).join(", "),
        subject: `Stock update reminder – ${name}`,
        text: [
          `${statusLine}`,
          ``,
          `Pharmacy: ${name}`,
          `Last reviewed/confirmed: ${last} (IST)`,
          ``,
          `Update your stock, then review and publish at ${admin}.`,
          `If nothing changed, use “Confirm no changes” on the same page.`,
          ``,
          `This is an automated reminder. The website will not change until you publish or confirm.`,
        ].join("\n"),
      });
      await db.from("reminder_settings").update({ last_reminder_sent_at: now.toISOString() }).eq("pharmacy_id", r.pharmacy_id as string);
      results.push({ pharmacy_id: r.pharmacy_id as string, sent: true, reason: decision.status });
    } catch {
      results.push({ pharmacy_id: r.pharmacy_id as string, sent: false, reason: "send failed" });
    }
  }
  return NextResponse.json({ ok: true, smtp: smtpReady, results: results.map(({ sent, reason }) => ({ sent, reason })) });
}

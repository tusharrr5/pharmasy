# Deployment

The reference target is **Vercel (Pro) + Supabase (Pro)**. Any Node 20+ host that can run `next start` works. The cron job and `X-Forwarded-For` handling then need adapting (see the last section).

> **Free plans are not a commercial option.** Vercel's Hobby plan terms limit it to personal or non-commercial use, and Supabase's Free plan pauses projects after a week of inactivity and has no backups. A paid pharmacy website should run on paid plans. See `docs/HOSTING-COSTS.md`.

## 1. Supabase project

1. Create a project in the **Mumbai (ap-south-1)** region, which is closest to UP users and keeps data in India.
2. Apply the migrations from your machine:
   ```bash
   npx supabase link --project-ref <your-project-ref>
   ```
   ```bash
   npx supabase db push
   ```
   This creates the schema, RLS policies, views, functions and the two storage buckets (`public-assets`, public; `documents`, private).
3. **Authentication → Providers → Email**: keep email/password enabled, **disable sign-ups**, and set minimum password length to 12 with upper case, lower case and digits (matching `supabase/config.jsonc`).
4. **Authentication → URL configuration**:
   - Site URL: `https://<your platform domain>`
   - Redirect URLs: `https://*.<ROOT_DOMAIN>/admin/accept`, plus `https://<each custom domain>/admin/accept`
5. **Authentication → SMTP**: configure your own SMTP provider. Invitation and password-recovery emails depend on it, and the built-in mailer is heavily rate-limited.
6. **Authentication → Email templates**: make the **Invite user** and **Reset password** links point to the app's acceptance page, which consumes the token only when the person presses the button. That way email link scanners cannot use up the link.
   - Invite: `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=invite`
   - Reset password: `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=recovery`

   The onboarding script prints links in exactly this form, so it works even before the templates are changed. For invites sent from the dashboard, set the redirect to `https://<domain>/admin/accept`.
7. **Settings → API**: copy the project URL, `anon` key and `service_role` key.
8. Turn on backups and PITR to match your recovery needs (daily backups are included on Pro).

## 2. Vercel project

1. Import the Git repository. The framework preset is Next.js and the build command is `next build`.
2. Set the environment variables (Production, and separately Preview) from `.env.example`:

   | Variable | Production value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | from Supabase |
   | `SUPABASE_SERVICE_ROLE_KEY` | from Supabase (**server only**) |
   | `RATE_LIMIT_SECRET`, `CRON_SECRET` | `openssl rand -base64 48` each |
   | `ROOT_DOMAIN` | e.g. `pharmacysites.in` |
   | `DEFAULT_PHARMACY_SLUG` | empty for multi-pharmacy; the slug for a single-pharmacy deployment |
   | `NEXT_PUBLIC_SITE_URL` | `https://pharmacysites.in` |
   | `DEMO_MODE` | `false` |
   | `SMTP_*` | for weekly reminder emails |

   Use a **separate Supabase project** for Preview deployments. Only there should you set `DEMO_MODE=true` and seed demo data (`ALLOW_REMOTE_DEMO_SEED=true` is required for a remote seed).
3. **Domains**: add `ROOT_DOMAIN` and a wildcard `*.ROOT_DOMAIN` (wildcards require Vercel's nameservers), plus each pharmacy's custom domain. Then map each custom domain to its pharmacy in `pharmacy_domains`. The onboarding script does this.
4. **Cron**: `vercel.json` schedules `GET /api/cron/reminders` daily at 03:30 UTC (09:00 IST). Vercel sends `Authorization: Bearer $CRON_SECRET` automatically.
5. Deploy, then check:
   ```bash
   curl -s https://<ROOT_DOMAIN>/api/health
   ```
   It should return `{"ok":true}`. Then open a pharmacy subdomain.

## 3. First pharmacy

Follow [docs/ONBOARDING.md](docs/ONBOARDING.md). In short: write a JSON config, then run `npm run onboard -- --config onboarding/<slug>.json` with the **production** env loaded. Send the one-time links privately. The owner then sets a password, fills in details, publishes stock, and switches the site to published.

## 4. Release checklist

- [ ] `npm run lint && npm run typecheck && npm test` pass (unit + DB against a local stack).
- [ ] `npm run test:e2e` and `npm run test:e2e:prod` pass locally.
- [ ] `npm run audit:deps` is clean.
- [ ] Migrations applied to production **before** deploying code that needs them (`supabase db push`).
- [ ] `DEMO_MODE=false` in Production. No `is_demo` pharmacies in the production database:
  ```sql
  select slug from pharmacies where is_demo;
  ```
- [ ] Security headers present:
  ```bash
  curl -sI https://<domain>/ | grep -i content-security
  ```
- [ ] The regulatory caveats in `REGULATORY-REQUIREMENTS.md` have been reviewed against the original circular.

## 5. Operations

- **Cache after manual DB changes**:
  ```bash
  curl -X POST https://<domain>/api/revalidate -H "Authorization: Bearer $CRON_SECRET" -H "Content-Type: application/json" -d '{"slugs":["<slug>"],"domains":true}'
  ```
- **Restore a public stock list**: the owner uses `/admin/publish` → history → restore (snapshots are kept).
- **Remove a pharmacy**: `delete from pharmacies where slug = '…'` cascades to all its rows. Delete its Storage folders `<pharmacy_id>/` in both buckets, then call revalidate.
- **Rotate secrets**: change them in Vercel and redeploy. Rotating `RATE_LIMIT_SECRET` resets rate-limit counters.
- **Monitor**: Vercel function errors, Supabase database size, and the size of `private.rate_limits` (see SECURITY.md §4).

## 6. Hosting elsewhere (not Vercel)

- Run `npm ci && npm run build && npm run start` behind a TLS-terminating reverse proxy. Set `X-Forwarded-For` to the real client IP and **overwrite** any value the client sends (SECURITY.md §4.1).
- Schedule the reminder job with any cron:
  ```bash
  curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://<domain>/api/cron/reminders
  ```
- With more than one app instance, Next's data cache is per instance. Use a shared cache handler, or accept up to 5 minutes of staleness after edits on other instances.

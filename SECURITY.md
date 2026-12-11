# Security

This document describes the security model, what is tested, and the known limitations. Report vulnerabilities privately to the operator of your deployment. Do not open public issues for them.

## 1. Data the system holds

| Data | Where | Who can read it |
|---|---|---|
| Public pharmacy profile: name, **shop** address, business phone and email, hours, branding | `pharmacies` | Public, only through `public_pharmacy_profiles` and only while `is_published` |
| Licences (number, type, holder, authority, dates) | `pharmacy_licences` | Public view (non-archived), members |
| Pharmacists (name, registration number, council, qualification, photo) | `pharmacists` | Public view (non-archived), members. Archived history stays private |
| Uploaded documents (licence copies and so on) | Private bucket `documents` + `uploaded_documents` | Members via 60-second signed URLs. Public only if **redacted + marked public + authorised by the owner** |
| Draft inventory, import jobs, snapshots | `inventory_drafts`, `import_*`, `inventory_snapshots` | Members only. The public sees only the *published* snapshot, through `search_public_inventory` and `public_inventory` |
| Audit log | `audit_logs` | Owner and manager of that pharmacy. Never the public |
| Accounts and memberships | Supabase Auth, `pharmacy_users` | The user; owners see their pharmacy's members |
| Rate-limit buckets | `private.rate_limits` | Nobody via the API. Keys are HMACs, so raw IPs and emails are never stored |

**Data that is never collected:** customer or patient data, prescriptions, medical histories, orders, payments, Aadhaar, PAN, residential addresses. No form asks for them. Operators must not add such fields.

Pharmacist photos live in the **public** bucket `public-assets`. Anyone with the URL can fetch them (the URL contains a random UUID). Archiving a pharmacist deletes the photo.

## 2. Controls

### Database (primary control)
- **Row Level Security on every table** in `public`. Anonymous users have *no* grants on base tables. Tests assert error `42501` on 16 base tables.
- The public reads only through `security_barrier` views (`public_*`) and the `search_public_inventory` RPC, which expose an explicit column list. Inventory columns are further masked by each pharmacy's `public_inventory_fields`. Unselected columns come back `null`, never as the real value.
- Role helpers live in schema `private`, which is not exposed through PostgREST. Roles are **owner > manager > staff**:
  - staff edit inventory only;
  - managers can also manage licences, pharmacists, settings and imports;
  - only owners can make documents public, restore snapshots, publish the site, and manage members.
- Cross-pharmacy isolation: every policy checks membership of the row's `pharmacy_id`. This is tested for read, insert, update and delete across two pharmacies.
- Publication is done by `SECURITY DEFINER` functions (`publish_inventory`, `reconfirm_inventory`, `restore_inventory_snapshot`) that check the caller's role, require an explicit confirmation, run in one transaction, and write the audit log. A failure rolls back fully, and the previous public list stays live (tested by injecting a failing trigger).
- Every change to audited tables is logged by trigger: who, when, and which fields changed.
- Money is stored as integer paise, with CHECK constraints against negative or absurd values.

### Application
- **Service-role key** is used only in `src/lib/supabase/admin.ts` (`server-only`), by the reminder cron job and by operator scripts. The admin UI runs as the signed-in user, so RLS applies.
- **Proxy (`src/proxy.ts`)**:
  - nonce-based CSP (`script-src 'self' 'nonce-…' 'strict-dynamic'`, `frame-ancestors 'none'`, `object-src 'none'`, and `img-src` limited to self plus the Supabase origin);
  - `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS on HTTPS;
  - `/admin` is `no-store` and `noindex`. `X-Powered-By` is removed.
- **Auth**: Supabase email and password. Sign-up is disabled, so accounts exist only by invitation. The minimum password is 12 characters with upper case, lower case and a digit. Invitation links are consumed by a button POST, not on page load, so link scanners cannot burn them. Logout is local-scope.
- **Rate limiting** (Postgres-backed, so it works across serverless instances), with buckets keyed by HMAC of `RATE_LIMIT_SECRET`:
  - login: 8 attempts per 15 minutes per IP and per email (invite acceptance shares the same budget, per IP);
  - imports: 20 per hour;
  - uploads: 40 per hour;
  - CSV exports and public stock downloads: 30 per 10 minutes.
- **Server actions**: every action re-checks the session and role server-side and validates input with Zod. Client checks are for convenience only.
- **Uploads** (`src/lib/uploads.ts`):
  - the file type is detected by magic bytes, never by extension or the browser's MIME type;
  - size limits are enforced;
  - images are re-encoded with sharp, which strips EXIF/GPS and any embedded payloads;
  - PDFs are rejected if they contain active content (`/JavaScript /JS /Launch /EmbeddedFile /OpenAction /AA /RichMedia /XFA /SubmitForm /ImportData`).
- **Imports** (`src/lib/import`):
  - limits of 5 MB, 20,000 rows, 60 columns and 1,000 characters per cell;
  - for XLSX: entry-count, uncompressed-size and compression-ratio limits (zip-bomb guard); only the needed XML parts are read, and external entities are never resolved;
  - cells starting with `= + - @`, tab or CR are neutralised on every CSV/XLSX export (formula injection).
- **Operator endpoints**: `/api/cron/reminders` and `/api/revalidate` require `Authorization: Bearer $CRON_SECRET`, compared in constant time. They return no pharmacy data. Both are tested to refuse missing or wrong secrets.
- **Demo data**: the seed refuses to run unless `DEMO_MODE=true`. It also refuses `NODE_ENV`/`VERCEL_ENV=production` and non-local Supabase URLs, unless `ALLOW_REMOTE_DEMO_SEED=true` is set explicitly. Demo pharmacies carry a visible banner, are `noindex`, and are skipped by reminders. Demo passwords are random per seed and are written only to the gitignored `.demo-credentials.local` (mode 600).

## 3. What is tested

All of the following run against a real local Supabase stack. Results as of 11 Dec 2026: Vitest 146/146 (94 unit + 52 DB), Playwright 49/49 on both the dev server and the production build.

- **RLS** (`tests/db/rls.test.ts`, 33 tests):
  - the public cannot read base tables, the audit log, drafts, import jobs, private documents or memberships;
  - views mask unselected fields, and search does not leak unpublished rows;
  - cross-pharmacy reads and writes are denied; role boundaries hold;
  - deleting a pharmacy cascades cleanly.
- **Publication** (`publish.test.ts`): confirmation is required; timestamps never change on reads; reconfirmation works; a failed publication rolls back; restore is owner-only; the audit trail is written; money stays exact to the paisa.
- **e2e**:
  - login, logout and the rate limiter; unauthorised and cross-pharmacy URL access;
  - private documents return 404 to the public;
  - security headers and CSP;
  - no cart, order or prescription features exist;
  - operator-endpoint auth;
  - axe WCAG 2.2 A/AA checks on public pages (English and Hindi) and 14 admin pages.

## 4. Known limitations and operator responsibilities

1. **`X-Forwarded-For` trust**: rate limiting uses the left-most `X-Forwarded-For` address. On Vercel the platform sets this header, so it is reliable. Behind another proxy or load balancer that passes the client's header through unchanged, a client can spoof it and evade per-IP limits. The per-email login limit still applies. Configure your proxy to overwrite the header, or adapt `clientIp()` in `src/lib/rate-limit.ts`.
2. **PDF scanning is heuristic**: the active-content check reads the raw bytes. Content inside compressed object streams is not decompressed and inspected. PDFs are only served as downloads from Supabase Storage, never rendered inline by the app, but treat this as defence in depth, not a sanitiser. Publishing an image (re-encoded) is safer than a PDF.
3. **Rate-limit table growth**: `rate_limit_hit` is callable by anonymous users, because it is needed before login and for public CSV downloads. Rows are keyed per bucket and per HMAC key (so one row per distinct IP or email, not per request), and about 2% of calls prune rows older than a day. A client rotating many IP addresses or emails can still grow the table. Monitor its size, and consider platform-level rate limiting (Vercel Firewall or a WAF) in front of `/admin/login`.
4. **Managers and `is_published`**: at the database grant level a manager can update `pharmacies.is_published`. The app restricts the toggle to owners in the server action. If you build other clients against the API, enforce this there too, or add a trigger.
5. **Hostname routing view**: `public_pharmacy_domains` lists the hostname → slug mapping for *all* pharmacies, including unpublished ones, so that owners can reach `/admin` on their own domain before launch. An unpublished pharmacy's public pages still return 404, but its slug and domains can be listed.
6. **Cache after out-of-band changes**: public pages are cached for up to 5 minutes, and changes made in `/admin` expire the cache immediately. Changes made directly in the database (SQL, scripts) do not. Call `POST /api/revalidate`, which the seed and onboarding scripts do automatically.
7. **Photos and logos are public by URL** (see §1).
8. **Email delivery**: reminder emails use your SMTP provider. Invitation and recovery emails use Supabase Auth's mailer, which must be configured with your own SMTP in production (the built-in one is rate-limited and not meant for production).
9. **Backups and recovery**: snapshots allow restoring a previous public stock list. Database backups depend on your Supabase plan (see `docs/HOSTING-COSTS.md`).
10. **Dependencies**: `npm audit` reported 0 vulnerabilities on 11 Dec 2026. Re-run it regularly (`npm run audit:deps`).

## 5. Secrets checklist for production

- [ ] `SUPABASE_SERVICE_ROLE_KEY`, `RATE_LIMIT_SECRET` and `CRON_SECRET` set only as server environment variables (never `NEXT_PUBLIC_`).
- [ ] `DEMO_MODE=false`. No demo pharmacies in the production database.
- [ ] Supabase Auth: sign-up disabled, custom SMTP configured, site URL and redirect URLs set to your domains only.
- [ ] `.env*`, `.demo-credentials.local` and `onboarding/*.json` never committed (they are in `.gitignore`).
- [ ] Rotate `CRON_SECRET` and `RATE_LIMIT_SECRET` if they are exposed. Rotating `RATE_LIMIT_SECRET` resets rate-limit buckets.

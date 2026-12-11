# Architecture

## Overview

```
Browser ── HTTPS ──> Next.js 16 (App Router, Node runtime, Vercel or any Node host)
                      │  src/proxy.ts      tenant + CSP nonce + /admin session refresh
                      │  (site)/*          public pages: server components, cached per pharmacy
                      │  admin/*           authenticated admin: server components + server actions
                      │  api/*             health, cron reminders, cache revalidation
                      ▼
                    Supabase
                      ├─ Postgres  RLS on every table; public reads only via views/RPC
                      ├─ Auth      email + password, invitation only
                      └─ Storage   public-assets (logos, photos) · documents (private)
```

There is no separate API server. Admin pages run as the **signed-in user**: the Supabase client carries the user's JWT, so Row Level Security enforces tenancy and roles even if application code has a bug. The service-role key is used only by the reminder cron job and by operator scripts.

## Multi-pharmacy tenancy

One deployment serves many pharmacies. Every table carries `pharmacy_id`. The proxy and `src/lib/tenant.ts` resolve the pharmacy from the request host:

1. an exact hostname match in `pharmacy_domains` (custom domains such as `sharmamedical.in`, with or without port in development);
2. `<slug>.ROOT_DOMAIN` (subdomains, e.g. `sharma.yourplatform.in`);
3. `DEFAULT_PHARMACY_SLUG` (single-pharmacy deployments).

Nothing is hard-coded per pharmacy. Name, address, hours, colours, logo, language, type (retail/hospital) and public fields all come from the database.

## Data model (main tables)

| Table | Purpose |
|---|---|
| `pharmacies` | Profile, branding, type, `is_published`, `is_demo`, `current_snapshot_id` |
| `pharmacy_domains` | Hostname → pharmacy |
| `pharmacy_users` | Membership and role (`owner` / `manager` / `staff`) |
| `pharmacy_settings` | Public inventory fields, price-list switch, notes |
| `reminder_settings` | Update interval (default 7 days), reminder weekday, notification emails |
| `pharmacy_licences`, `pharmacists` | Disclosure records (archivable; history kept) |
| `uploaded_documents` | Metadata for files in Storage. Public only if redacted + public + owner-authorised |
| `medicines` | Medicine identity per pharmacy (name, generic, brand, manufacturer, strength, form, pack) |
| `inventory_drafts` | The **editable** stock list (batch, expiry, quantity, prices in paise, availability) |
| `inventory_snapshots`, `published_inventory` | **Immutable** published lists. `kind` = `publish` or `reconfirm` |
| `import_jobs`, `import_rows` | Staged CSV/XLSX imports |
| `audit_logs` | Trigger-written change log (who, when, changed fields) |
| `private.rate_limits` | HMAC-keyed counters (not exposed via the API) |

Migrations: `supabase/migrations/2026110100000{0..5}_*.sql`. Schema, then functions and triggers, then RLS and grants, then public views, then storage, then admin views.

## Draft → publish workflow

```
 edit / import ──> inventory_drafts ──(validate, preview, diff)──> publish_inventory()
                                                                   │  one transaction:
                                                                   │  - copy drafts -> published_inventory (new snapshot)
                                                                   │  - point pharmacies.current_snapshot_id at it
                                                                   │  - audit log
 nothing changed ──────────────────────────────────────────────> reconfirm_inventory()
                                                                   new snapshot (kind=reconfirm) sharing the
                                                                   previous data snapshot; only "last confirmed" moves
```

- The public site reads **only** the current published snapshot, so drafts never leak.
- `stock_last_confirmed_at` (last publish or reconfirm) and `stock_data_published_at` (last real data change) are both shown publicly. They are only set by these functions, never by reads, page views or cron.
- Freshness is computed in Asia/Kolkata against `update_interval_days`: up to date → due → overdue. Overdue lists show a public warning.
- `restore_inventory_snapshot()` (owner only) republishes an earlier snapshot. `reset_draft_to_published()` discards draft edits.
- A publication that fails at any step rolls back completely, and the previous list stays live.

## Imports

`/admin/import`: upload (CSV or XLSX, hardened parser in `src/lib/import`) → rows staged in `import_rows` → column mapping (saved per pharmacy) → `validateRows` (Zod, normalisation, money parsing to paise, Indian date formats) → `classify_import_job()` (insert / update / unchanged / duplicate / remove) → preview with counts, problem rows and downloadable error report → `apply_import_job()` in one transaction. Modes:

- **partial update**: only mapped columns overwrite existing rows; unmatched rows are inserted;
- **full replace**: rows missing from the file are removed from the draft, which requires an extra confirmation tick.

Applying changes only the draft. Publishing is still a separate, explicit step. Jobs can be cancelled at any point before apply.

## Public pages and caching

`src/lib/public-data.ts` wraps every public query in `unstable_cache`, tagged `pharmacy:<slug>`, with a 5-minute TTL. Admin server actions call `updateTag()` after any change that affects public output, so edits show immediately. Out-of-band changes (scripts, SQL) call `POST /api/revalidate`. The stock search uses the `search_public_inventory` RPC (pg_trgm GIN index on the published rows), measured at 59 ms for a search over 10,000 records on the local stack.

Public pages are fully server-rendered (no streaming skeleton) and use system Devanagari fonts for Hindi, which keeps LCP under 1 s on Lighthouse's simulated mobile profile.

## Public design system (redesign, Dec 2026)

- Tokens live in `src/app/globals.css` (forest `#104B38`, sage `#DCEBE1`, background `#FAFBF9`). Inter is used for UI, tables and data. Playfair Display (`font-display`) is used only for editorial headings, and Hindi headings fall back to sans. `.tabular` is applied to numbers.
- The page width comes from `container-site` (max 1440px). Each public page wraps itself in `PageShell` and `PageTitle` (`components/site/bits.tsx`).
- The header nav's active state comes from `usePathname` in a client component (`components/site/nav.tsx`), because layouts don't re-render on client navigation. The language switcher's return path works the same way (`current-path-input.tsx`). The full nav appears at ≥1280px; below that a menu button is shown.
- Availability (`AvailabilityStatus`) and expiry (`ExpiryStatus`, `lib/dates.ts#expiryStatus`) are separate indicators. Expired stock is never shown as available.
- Migration `20261211000000_public_redesign.sql` is additive and backward-compatible:
  - `pharmacies.hero_image_path` holds an optional homepage banner, uploaded in Admin → Settings. Without one, a bundled image captioned "Illustrative image" is shown.
  - `pharmacy_settings.near_expiry_days` (default 60, range 0–365) is set in Admin → Disclosure settings.
  - Both columns are exposed through `public_pharmacy_profiles`.
  - `search_public_inventory` gains `p_expiry` (`expired|near|valid|none`). It filters on the *masked* expiry, so a pharmacy that hides expiry dates cannot have them inferred through the filter (covered by `tests/db/expiry.test.ts`).
- Directions links are not shown for demo pharmacies, whose addresses are fictional.

## QR and posters

`src/lib/qr.ts` generates PNG and SVG (via `qrcode`, error correction Q) and PDFs (via `pdfkit`, with Noto Sans and Noto Sans Devanagari embedded). The A4 poster is black-and-white: logo, name, licence number, large QR, URL, and the fixed English and Hindi sentences. The QR URL is the pharmacy's `website_url`, else its primary domain, else the current origin.

## Internationalisation

`src/lib/i18n/{en,hi}.ts` are typed dictionaries, and a test enforces key parity. Language comes from a `lang` cookie, falling back to the pharmacy's default language. `<html lang>` follows it.

## Directory layout

```
src/
  proxy.ts                     tenant, CSP nonce, admin session refresh
  app/
    (site)/                    public: /, licence, pharmacist, stock (+download), price-list,
                               disclosure, contact, privacy
    admin/login, accept        sign-in, invitation acceptance
    admin/(panel)/             overview, inventory (+export/template), import, publish,
                               licences, pharmacists, settings, disclosure, qr, activity, account,
                               documents
    api/health | cron/reminders | revalidate
    documents/[id]             public redacted documents (signed redirect)
  components/{ui,site,admin}
  lib/                         env, auth, tenant, public-data, revalidate, rate-limit, bearer,
                               uploads, documents, qr, dates, money, readiness, reminders,
                               import/*, inventory/*, validation/*, i18n/*, supabase/*
supabase/                      config.jsonc, migrations/
scripts/                       seed-demo.ts, onboard-pharmacy.ts, lib/
tests/
  unit/                        Vitest: money, dates, import parsing, uploads, QR decode, i18n, …
  db/                          Vitest against local Supabase: RLS, publish, import, 10k scale
  e2e/                         Playwright: public, admin, mobile, accessibility (axe)
docs/                          ONBOARDING.md, HOSTING-COSTS.md
```

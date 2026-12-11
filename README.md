# UP Pharmacy Disclosure Website: reusable template

A multi-pharmacy website for licensed medical stores and hospital pharmacies in Uttar Pradesh. It publishes the information that the **reported** October 2026 UP FSDA directions ask for:

- licence details;
- registered pharmacist;
- premises address;
- a weekly-updated medicine stock list;
- for hospital pharmacies, purchase price beside selling price;
- a QR code poster for the counter.

> ⚠️ **Not legal advice; no government affiliation.** The requirements are taken from news reports. The original signed circular (reported as FSDA/OC/2026-27/3208, effective 1 Nov 2026) **has not been independently verified**. Read [REGULATORY-REQUIREMENTS.md](REGULATORY-REQUIREMENTS.md) before any commercial rollout. Nothing in this software certifies compliance.

## Features

**Public site (Hindi / English, mobile-first, works from 320 px)**
- `/`: name, address, hours, licence and pharmacist summary, stock freshness, map link, contact.
- `/licence` and `/pharmacist`: multiple licences and pharmacists, with optional redacted licence copies.
- `/stock`:
  - search, filters, pagination, cards on mobile and a table on desktop;
  - full CSV download and print view;
  - the real "last confirmed" and "data last changed" timestamps (IST), plus a public **overdue** warning.
- An unknown quantity is never shown as 0.
- `/price-list`: hospital mode puts purchase price beside selling price, MRP, PTR and PTC, with the price unit per row. Missing prices are never invented.
- `/disclosure`, `/contact` (Google Maps link, no paid API) and `/privacy`.

**Admin (`/admin`)** with roles owner / manager / staff
- Overview with readiness indicators. It never claims "compliant".
- Settings: logo, colours, hours, type, language, and publishing the site.
- Licences and pharmacists: create, edit and archive (history kept), with photo and redacted-document upload.
- Inventory: CRUD, archive, quick edits, CSV export, Excel template.
- Import:
  - CSV or XLSX, column mapping (remembered), validation, duplicate detection;
  - preview with counts, invalid-row report, cancel;
  - transactional apply in full-replace or partial-update mode.
- Weekly workflow: edit or import → validate → preview and diff → explicit confirmation → **atomic publish**. **Reconfirm without changes** is a separate, honest action.
  - Published snapshots allow restore.
  - Timestamps are never refreshed automatically.
  - Reminder emails go out, and overdue states are shown.
- QR: PNG, PDF and an A4 black-and-white counter poster with the fixed English and Hindi text.
- Full audit trail (activity page) and an account page (password change).

**Platform**
- One deployment serves many pharmacies, via subdomains or custom domains. All data is DB-driven.
- Security:
  - Row Level Security on every table; public access only through views that expose approved fields;
  - nonce CSP;
  - rate limiting;
  - hardened file uploads and imports.
  
  See [SECURITY.md](SECURITY.md).
- Demo data ("Sharma Medical Store — Demo", Ghaziabad, plus a hospital demo and an optional 10k-row load test). It is env-guarded and never seeded in production.

## Stack

Next.js 16 (App Router, TypeScript strict), Tailwind CSS 4, shadcn-style UI components, Lucide icons, Supabase (Postgres, Auth, Storage), Zod, React Hook Form, `qrcode`, `pdfkit`, `sharp`, Vitest and Playwright.

## Local development

Prerequisites: Node 20+ (tested on 24), Docker (Docker Desktop, Colima or OrbStack).

1. Install:
   ```bash
   npm ci
   ```
2. Start a local Supabase stack. The npm script skips services this app doesn't need. It prints the URL, anon key and service-role key.
   ```bash
   npm run db:start
   ```
3. Configure:
   ```bash
   cp .env.example .env.local
   ```
   Fill in the keys from step 2. Set `DEMO_MODE=true` and `DEFAULT_PHARMACY_SLUG=sharma-demo`. Generate the two secrets:
   ```bash
   openssl rand -base64 48
   ```
4. Seed the demo data. Logins are written to `.demo-credentials.local`. Add `-- --load-test` for a 10,000-record pharmacy.
   ```bash
   npm run seed:demo
   ```
5. Run:
   ```bash
   npm run dev
   ```
   Then open:
   - http://sharma-demo.localhost:3000 (retail)
   - http://hospital-demo.localhost:3000 (hospital)
   - http://sharma-demo.localhost:3000/admin

   `*.localhost` resolves to 127.0.0.1 in modern browsers.

Re-create the database from migrations at any time with `npm run db:reset`, then seed again.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run lint` / `typecheck` | ESLint / `tsc --noEmit` |
| `npm run test:unit` | Unit tests (no services needed) |
| `npm run test:db` | RLS, publication, import and 10k-scale tests against the **local** Supabase stack |
| `npm test` | Both of the above |
| `npm run test:e2e` | Playwright (re-seeds demo data; starts `next dev` if needed) |
| `npm run test:e2e:prod` | Builds, then runs Playwright against `next start` on port 3100 |
| `npm run db:start` / `db:stop` / `db:reset` | Local Supabase stack |
| `npm run seed:demo` | Demo data (refuses production and remote databases) |
| `npm run onboard -- --config onboarding/<x>.json` | Create a real pharmacy and print one-time setup links |
| `npm run audit:deps` | `npm audit` for production dependencies |

All database and e2e tests refuse to run against a non-local Supabase URL.

## Test results (11 December 2026, this repository, local stack)

| Check | Result |
|---|---|
| ESLint | 0 problems |
| TypeScript (`strict`) | 0 errors |
| `next build` | succeeds (42 routes) |
| Unit tests | 94 / 94 passed (8 files) |
| Database tests | 52 / 52 passed (4 files: RLS 33, publish 11, import 5, scale 3) |
| Playwright on `next dev` | 49 / 49 passed (desktop and Pixel 7 projects, incl. axe WCAG 2.2 A/AA audits of 26 page views: 9 public, 3 hospital and Hindi, 14 admin) |
| Playwright on production build | 49 / 49 passed |
| Scale (10,000 records) | publish 348 ms, search 59 ms, reconfirm 3 ms |
| Lighthouse 13.8 (production build, simulated mobile, median of 3) | Performance 98–100, Accessibility 100, Best practices 100 on 10 public pages in English and Hindi. SEO 66 on demo sites **only because demo sites are deliberately `noindex`** (the single failing audit is `is-crawlable`) |
| `npm audit` | 0 vulnerabilities |

Lighthouse was measured against `localhost`, so real-world network latency to Vercel and Supabase is not included.

## Documentation

- [ARCHITECTURE.md](ARCHITECTURE.md): tenancy, data model, publish workflow, caching
- [SECURITY.md](SECURITY.md): controls, tests, known limitations
- [DEPLOYMENT.md](DEPLOYMENT.md): Vercel and Supabase production setup, release checklist
- [REGULATORY-REQUIREMENTS.md](REGULATORY-REQUIREMENTS.md): reported requirements, feature mapping, unverified items
- [docs/ONBOARDING.md](docs/ONBOARDING.md): adding a pharmacy, weekly routine
- [docs/HOSTING-COSTS.md](docs/HOSTING-COSTS.md): commercial hosting cost estimate

## Known limitations

- **The circular is unverified** (see above). Two of the three news sources could not be read automatically.
- Member management (add or remove staff) is not in `/admin` yet. Operators do it in Supabase (docs/ONBOARDING.md §E).
- Published snapshots are kept indefinitely. There is no retention or pruning job.
- PDF uploads are checked heuristically, and compressed object streams are not inspected (SECURITY.md §4).
- Rate limiting trusts the left-most `X-Forwarded-For`, which is correct on Vercel and must be configured elsewhere.
- Hindi uses the device's Devanagari system font on the website. PDFs embed Noto fonts.
- Reminder emails need your own SMTP. Without it, the cron job only reports who is due.

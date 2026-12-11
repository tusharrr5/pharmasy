# Commercial hosting cost estimate

**Prices as read from vercel.com/pricing, vercel.com/legal/terms and supabase.com/pricing on 11 December 2026.** All figures are in USD and exclude GST and other taxes. Plans and prices change, so re-check them before quoting a customer. Rupee figures are only illustrative and assume ₹88 = $1; use the current rate.

## Why free plans are excluded

- **Vercel Hobby**: Vercel's Terms of Service (§4, updated 19 Oct 2026) restrict the Hobby plan to personal or non-commercial use. A website a pharmacy pays for is commercial.
- **Supabase Free**: projects pause after 1 week of inactivity, and there are no daily backups. Neither is acceptable for a site that must be reachable from a QR code at the counter at all times.

## Unit prices used

| Item | Price | Included |
|---|---|---|
| Vercel Pro | $20 / month platform fee; developer seats $20 / member / month (viewer seats free) | $20 usage credit, 1 TB Fast Data Transfer, 10 M CDN requests, cron jobs, unlimited custom domains |
| Vercel overage | Data transfer $0.15/GB; function invocations $0.60 per 1 M; active CPU from $0.128/h | Default on-demand budget $200 (adjustable spend cap) |
| Supabase Pro | $25 / month per organisation | $10 compute credit (= one Micro instance), 8 GB database, 100 GB storage, 250 GB egress, 100k MAU, daily backups kept 7 days, never paused |
| Supabase compute | Micro $10, Small $15, Medium $60 per month | Net cost = price − $10 credit for the first project |
| Supabase overage | Disk $0.125/GB, storage $0.0213/GB, egress $0.09/GB | |
| Supabase PITR (optional) | $100 / month per 7 days of retention | |

How Vercel counts the first developer seat against the $20 platform fee was not clear from the pricing page. The table below shows the range for one developer.

## Workload assumptions

- A public page is about 420 KB on the first visit and about 20–30 KB afterwards (cached assets), measured with Lighthouse on the production build. Even 100 pharmacies with 1,000 page views each per day is about 1.3 TB/month at the first-visit size. In practice most visitors are repeat visitors, so the real figure is far lower. Watch Vercel's data-transfer meter, which includes 1 TB.
- Database: about 1 KB per stock row including indexes. Each **publish** stores a full copy of the list (snapshot). A **reconfirmation** stores no copy. A 1,000-row pharmacy publishing every week adds about 50 MB a year. Snapshots are kept indefinitely; there is no pruning job yet, so add a retention policy once the database grows.
- Storage: logos, photos and redacted documents, a few MB per pharmacy.
- Auth: 1–3 users per pharmacy, far below the 100k MAU included.
- Email: reminder emails go through your own SMTP provider, and Supabase Auth also needs custom SMTP. Costs vary by provider and were **not verified**; at a few hundred emails a month, many providers charge little or nothing.

## Monthly estimates

| Scenario | Vercel | Supabase | Total (USD) | ≈ INR |
|---|---|---|---|---|
| **Pilot**: 1–10 pharmacies, Micro compute | $20–40 | $25 | **$45–65** | ₹4,000–5,700 |
| **Growth**: 10–100 pharmacies, Small compute | $20–40 | $25 + $5 = $30 | **$50–70** | ₹4,400–6,200 |
| **Scale**: 100–300 pharmacies, Medium compute, light overage | $20–40 + ~$20 | $25 + $50 + ~$10 disk | **$125–145** | ₹11,000–12,800 |
| Optional: PITR, 7 days | | +$100 | | +₹8,800 |

Per pharmacy, infrastructure costs drop from about ₹500/month at 10 pharmacies to under ₹100/month at 100. Not included:

- domain names (paid by the pharmacy or by you, about ₹700–1,000/year for a `.in`, not verified);
- SMTP;
- monitoring;
- your support time;
- GST;
- the professional review of the circular (REGULATORY-REQUIREMENTS.md).

## Load tested

On the local stack, with a 10,000-record pharmacy:

- a full publication took 348 ms;
- a public search took 59 ms;
- a reconfirmation took 3 ms.

Pages scored 98–100 for Lighthouse performance on simulated mobile. These numbers come from a single developer laptop, not from production infrastructure.

# Regulatory requirements: what this template is built against

> **The original signed circular has NOT been independently verified.**
> Everything below comes from secondary news reporting and from the project brief.
> No one working on this template has seen the circular text, its annexures or any
> later amendment. Before selling or deploying this template commercially, obtain the
> circular from the UP Food Safety and Drug Administration (FSDA) or from a Drug
> Inspector, have a qualified person read it, and update this document and the software.
>
> This software does not make a pharmacy "compliant" and carries no government approval
> or certification. It is a publishing tool. The pharmacy is responsible for the accuracy
> of what it publishes and for meeting whatever the authority actually requires.

Last reviewed: 11 December 2026.

## 1. What is reported

| Item | As reported | Source |
|---|---|---|
| Issuing authority | Food Safety and Drug Administration, Uttar Pradesh. Issued by the FSDA Commissioner | Pharmabiz |
| Circular number | **FSDA/OC/2026-27/3208** (reported) | Pharmabiz, project brief |
| Implementation date | **1 November 2026** (reported) | Pharmabiz, project brief |
| Applies to | Retail pharmacies (medical stores) and hospital-attached pharmacies in UP | Pharmabiz |
| Means of access | Public information reachable through counter signage, a mobile app or a scannable QR code | Pharmabiz |
| Enforcement | District Drug Inspectors and Assistant Commissioners (Drugs) monitor the rollout. Headlines describe an inspection drive covering hospital pharmacies | Pharmabiz (body); TOI and The Statesman (headlines only, see §2) |

### Reference URLs

1. Pharmabiz, 13 Oct 2026: <https://www.pharmabiz.com/NewsDetails.aspx?aid=191210&sid=1>
2. Times of India (Lucknow): <https://timesofindia.indiatimes.com/city/lucknow/fsda-drive-check-of-drug-details-on-pharmacies-sites/articleshow/136141462.cms>
3. The Statesman (Lucknow): <https://www.thestatesman.com/cities/lucknow/up-fsda-launches-special-drive-for-patients-benefit-all-hospital-pharmacies-in-the-state-to-be-inspected-1503666501.html>

## 2. What was checked, and how

On 11 December 2026 all three URLs were fetched with an automated tool.

- **Pharmabiz** loaded and was read. The circular number, implementation date, applicability, and the item list in §3 come from this article. It paraphrases the circular and does not quote it.
- **Times of India** could not be fetched (the site refuses automated access). **Not read.**
- **The Statesman** returned HTTP 403. **Not read.**

Only the headlines of the last two are known, and they appear in their URLs. They refer to a drive checking drug details on pharmacy websites, and to inspection of hospital pharmacies. None of their content has been checked. A person should read both articles directly.

Today's date (11 Dec 2026) is after the reported 1 Nov 2026 implementation date. Nothing read so far says whether the date was extended, relaxed or challenged (the Pharmabiz headline says a retailers' association sought relief). **Check the current status.**

## 3. Requirement → feature mapping

"Reported" means the item appears in the Pharmabiz article. "Brief" means it comes from the project brief only and has not been confirmed in any source read.

| # | Requirement | Basis | Implemented as | Verified by |
|---|---|---|---|---|
| R1 | Publish valid drug licence number(s) | Reported | `/licence`: every active licence with number, type, holder, authority, issue and expiry dates, status, and an optional redacted licence copy. Multiple licences; archive. | e2e `public.spec`, DB `rls.test` |
| R2 | Publish details of the registered pharmacist(s) | Reported (details not specified) | `/pharmacist`: name, registration number, council, qualification, optional photo, primary pharmacist first. Multiple pharmacists; archive. History is kept privately. | e2e, DB |
| R3 | Publish the premises address | Reported | Home and `/contact`: shop address, phone, hours, and a Google Maps link (no paid API). | e2e |
| R4 | Publish stock inventory, updated weekly | Reported ("weekly stock inventory updates") | `/stock`: search, filters, pagination, CSV download, print view. Weekly workflow in `/admin/publish` (validate, preview, confirm, publish, or explicit reconfirmation). The public "last confirmed" and "data last changed" timestamps are never refreshed automatically. Lists past the configured interval show "overdue" publicly. Reminder emails are sent. | DB `publish.test`, e2e `admin.spec` |
| R5 | Hospital pharmacies: publish procurement (purchase) price alongside selling price | Reported | Hospital mode always shows `/price-list`, with purchase price and selling price emphasised side by side, plus MRP, PTR and PTC if enabled. Each row shows its price unit (per strip, per tablet and so on). A missing price shows "—" with the note that missing prices are never estimated. The admin overview lists a hospital pharmacy as *missing information* until both purchase and selling price are switched on in public fields. | e2e `public.spec`, unit `money` and `readiness` tests |
| R6 | Information reachable from the counter, for example by QR code | Reported | `/admin/qr`: PNG, PDF and an A4 black-and-white counter poster with the exact English and Hindi wording from the brief. No government logos. | unit `qr.test` (QR decoded), e2e |
| R7 | Hindi and English | Brief | Every public and admin page in both languages, with a switcher. | e2e `a11y.spec` (Hindi), dictionary parity test |
| R8 | Missing stock never shown as zero | Brief (good practice) | A blank quantity is stored as unknown, never as 0, and shown as "Quantity not reported". Expired batches are flagged as expired. | DB `publish.test`, e2e |
| R9 | Do not publish Aadhaar, PAN, residential address or unnecessary ID | Brief | No such fields exist. Licence copies must be marked "redacted" before they can be made public, and only the owner can publish a document. See SECURITY.md. | DB `rls.test` |

## 4. Not verified, or ambiguous

These items need the original circular. The template takes the conservative or configurable choice in each case.

1. **Whether a website is mandatory**, or whether counter signage, an app or a QR code alone is enough. The template provides both a website and a QR poster.
2. **Which pharmacist details** are required: photo, registration number, qualification, or duty hours. The template supports name, registration number, council, qualification and photo. The pharmacy chooses what to fill in.
3. **What "stock inventory" must contain** for retail pharmacies: the full list or only available items, quantities, batch, expiry, MRP. Columns are configurable under `/admin/disclosure` (public fields). The default shows name, generic or brand, manufacturer, strength, form, pack and MRP. Quantity, batch and expiry are off by default.
4. **Whether the purchase-price disclosure also applies to retail.** The template enables it only in hospital mode. Retail pharmacies can opt in through the public fields setting.
5. **Exact update frequency and deadline**: "weekly" is reported. The interval is configurable (default 7 days), and the overdue warning uses it.
6. **Whether a prescribed format, language, font size or placement** applies to the QR code or signage. Not known.
7. **Wholesalers and chain pharmacies**: applicability not stated.
8. **Penalties**: none reported.
9. **Whether the 1 Nov 2026 date stands** (see §2).
10. **Hospital pharmacies inside a hospital website**: whether the hospital's own site can host the information. The template supports a custom domain or subdomain per pharmacy.

## 5. Retail vs hospital mode

| | Retail (medical store) | Hospital pharmacy |
|---|---|---|
| `pharmacy_type` | `retail` | `hospital` |
| Licence, pharmacist, address, hours, QR | Yes | Yes (plus institution name) |
| Stock list (`/stock`) | Yes | Yes |
| Price list (`/price-list`) | Optional (owner switches it on) | **Always shown**: purchase price beside selling price, with MRP, PTR and PTC optional |
| Purchase price public | Off unless the owner selects it | Must be selected in public fields. Until it is, the overview lists it as missing |
| Price storage | Integer paise, exact to the paisa | Integer paise, with a per-row price unit displayed next to the prices |
| Weekly publish, reconfirm, overdue | Yes | Yes |

## 6. What the template does not do

- It does not take orders, prescriptions, payments or any patient data.
- It does not submit anything to FSDA or any portal.
- It does not certify accuracy. The pharmacy confirms each publication with an explicit tick, and the confirmation is logged in the audit trail.

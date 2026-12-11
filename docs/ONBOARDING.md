# Onboarding a pharmacy

Two parts: what the **operator** (you, the website provider) does, and what the **pharmacy** does. Allow about 30–60 minutes per pharmacy, plus time to prepare their stock file.

## A. Before you start: collect from the pharmacy

| Needed | Notes |
|---|---|
| Registered name as on the drug licence, and a display name | |
| **Shop / premises** address, PIN, district | Never a residential address |
| Business phone and email, business hours | Shown publicly |
| Type: retail medical store or hospital pharmacy (and hospital name) | Hospital mode shows the purchase-vs-selling price list |
| Domain: custom (e.g. `sharmamedical.in`) or a subdomain of your platform | Custom domains need a DNS change by the pharmacy |
| Owner's email (and optionally a manager's) | Each person gets their own login. No shared passwords |
| Drug licence numbers, types, issuing authority, validity | Entered by the pharmacy in /admin |
| Pharmacist name, registration number, council, qualification, photo | Photo is optional and shown publicly |
| Current stock list as Excel/CSV, if they have one | Use the template from /admin → Inventory → Excel template |

Do **not** collect Aadhaar, PAN, residential addresses or any patient data. If the pharmacy wants to show a licence copy, it must be redacted first (personal details blacked out).

## B. Operator steps

1. **Create the config** (it is git-ignored and may contain email addresses):
   ```bash
   cp onboarding/example-pharmacy.json onboarding/sharma-medical.json
   ```
   Edit the file:
   - `slug`: lower-case letters, digits and hyphens. It becomes `<slug>.ROOT_DOMAIN`.
   - `pharmacy_type`: `retail` or `hospital`.
   - `domains`: custom domains, first = primary. Use `[]` for subdomain-only.
   - `owner` and `managers` (role `manager` or `staff`).
2. **Run the script** with the production environment loaded:
   ```bash
   npm run onboard -- --config onboarding/sharma-medical.json
   ```
   It creates the pharmacy **unpublished**, maps its domains, creates the accounts (no passwords are set or printed), and prints a **one-time setup link** per person. It also expires the app's cache for that pharmacy.
3. **Deliver each link privately** (WhatsApp or phone to that person only). Links expire. To issue a fresh one, use Supabase → Authentication → Users → "Send password recovery".
4. **Custom domain**: add it in Vercel → Project → Domains, and ask the pharmacy to create the DNS record Vercel shows. Their site works on the subdomain meanwhile.
5. **Remove the config file** after onboarding if it holds personal email addresses.

## C. Pharmacy steps (owner)

Everything is in Hindi or English, on a phone or a computer.

1. Open the link and choose **Set password** (at least 12 characters, with upper case, lower case and a number).
2. **Settings**: logo, colours, business hours, address check, default language.
3. **Licences**: add each drug licence. To show a copy, upload a **redacted** scan and tick "I have redacted personal information". Only the owner can make a document public.
4. **Pharmacists**: add the pharmacist(s) and mark one as primary. Photo is optional.
5. **Disclosure settings**: choose which stock columns the public sees, the update interval (default 7 days), the reminder day, and reminder email addresses. Hospital pharmacies: switch on **purchase price** and **selling price**. The overview lists them as missing until they are on.
6. **Stock**: either
   - **Import**: download the Excel template, fill it, upload, check the column mapping, review the preview (invalid rows, duplicates, insert/update/remove counts), and apply; or
   - **Inventory**: add medicines one by one, or quick-edit quantities.
7. **Publish**: review the preview and the list of changes, tick the confirmation, and publish. The public page now shows the date and time (IST).
8. **Settings → Publish website**: switch it on. Until then the public site shows "not found".
9. **QR**: download the A4 poster, print it in black and white, and place it at the counter. Scan it with a phone to test.

## D. Every week (the pharmacy)

- Update stock (import or edit) → Publish. **Or**, if nothing changed, use **Confirm list without changes** on the Publish page. This records a review date but does not pretend the data changed.
- The overview shows *Up to date*, *Due* or *Overdue*. Overdue lists also show a warning on the public site. Reminder emails go out on the chosen weekday and daily once overdue (if SMTP is configured).
- Nothing is ever refreshed automatically. The public date only changes when someone publishes or confirms.

## E. Adding or removing staff later

Member management inside /admin is **not implemented yet**. The onboarding script refuses an existing slug, so it cannot add members either. For now the operator does it in the Supabase dashboard:

1. Authentication → Users → **Invite user** (their email).
2. In the SQL editor, give them a role:
   ```sql
   insert into pharmacy_users (pharmacy_id, user_id, role, display_name)
   select p.id, u.id, 'staff', 'Counter staff'
   from pharmacies p, auth.users u
   where p.slug = 'sharma-medical' and u.email = 'person@example.com';
   ```
3. To remove access, delete that `pharmacy_users` row (and optionally the auth user).

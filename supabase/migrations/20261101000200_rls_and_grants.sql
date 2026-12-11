-- =============================================================================
-- Row Level Security and privileges.
-- Principle: anon can read NOTHING from base tables. Public data is exposed only
-- through the curated views in the next migration. Authenticated users can only
-- see rows of pharmacies they are a member of, and write according to role.
-- =============================================================================

grant usage on schema private to authenticated, anon, service_role;
grant execute on all functions in schema private to authenticated, service_role;
revoke execute on all functions in schema private from anon, public;
revoke all on private.rate_limits from anon, authenticated, public;

-- Remove Supabase's default broad grants and re-grant precisely.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated, public;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke execute on functions from anon, public;

do $$
declare t text;
begin
  foreach t in array array['pharmacies','pharmacy_domains','pharmacy_users','pharmacy_settings','reminder_settings',
    'uploaded_documents','pharmacy_licences','pharmacists','medicines','inventory_drafts','inventory_snapshots',
    'published_inventory','price_records','import_jobs','import_job_rows','audit_logs']
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- pharmacies: members read; owner/manager update a fixed set of columns only.
-- ---------------------------------------------------------------------------
grant select on public.pharmacies to authenticated;
grant update (legal_name, display_name, pharmacy_type, institution_name, address_line1, address_line2, locality, city,
              district, state, pin_code, phone, alternate_phone, email, maps_url, website_url, logo_path,
              brand_primary, brand_secondary, business_hours, hours_note, default_language, is_published)
  on public.pharmacies to authenticated;

create policy pharmacies_select on public.pharmacies for select to authenticated
  using (id in (select private.member_pharmacy_ids()));
create policy pharmacies_update on public.pharmacies for update to authenticated
  using (id in (select private.member_pharmacy_ids(array['owner', 'manager'])))
  with check (id in (select private.member_pharmacy_ids(array['owner', 'manager'])));

-- ---------------------------------------------------------------------------
-- pharmacy_domains: members read; managed by platform operator (service role).
-- ---------------------------------------------------------------------------
grant select on public.pharmacy_domains to authenticated;
create policy pharmacy_domains_select on public.pharmacy_domains for select to authenticated
  using (pharmacy_id in (select private.member_pharmacy_ids()));

-- ---------------------------------------------------------------------------
-- pharmacy_users: a user sees their own membership; owners see the team.
-- Membership changes are made by the operator via service role (onboarding).
-- ---------------------------------------------------------------------------
grant select on public.pharmacy_users to authenticated;
grant update (display_name) on public.pharmacy_users to authenticated;
create policy pharmacy_users_select on public.pharmacy_users for select to authenticated
  using (user_id = (select auth.uid()) or pharmacy_id in (select private.member_pharmacy_ids(array['owner'])));
create policy pharmacy_users_update_self on public.pharmacy_users for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Settings tables
-- ---------------------------------------------------------------------------
grant select on public.pharmacy_settings, public.reminder_settings to authenticated;
grant update (public_inventory_fields, low_stock_threshold, show_price_list, price_list_note, disclosure_note,
              import_column_mapping) on public.pharmacy_settings to authenticated;
grant update (enabled, update_interval_days, reminder_weekday, notify_emails) on public.reminder_settings to authenticated;

create policy pharmacy_settings_select on public.pharmacy_settings for select to authenticated
  using (pharmacy_id in (select private.member_pharmacy_ids()));
create policy pharmacy_settings_update on public.pharmacy_settings for update to authenticated
  using (pharmacy_id in (select private.member_pharmacy_ids(array['owner', 'manager'])))
  with check (pharmacy_id in (select private.member_pharmacy_ids(array['owner', 'manager'])));
create policy reminder_settings_select on public.reminder_settings for select to authenticated
  using (pharmacy_id in (select private.member_pharmacy_ids()));
create policy reminder_settings_update on public.reminder_settings for update to authenticated
  using (pharmacy_id in (select private.member_pharmacy_ids(array['owner', 'manager'])))
  with check (pharmacy_id in (select private.member_pharmacy_ids(array['owner', 'manager'])));

-- ---------------------------------------------------------------------------
-- Licences, pharmacists, documents: owner/manager write; no hard deletes
-- (archive instead) so that history is preserved.
-- ---------------------------------------------------------------------------
grant select, insert, update on public.pharmacy_licences, public.pharmacists, public.uploaded_documents to authenticated;

create policy licences_select on public.pharmacy_licences for select to authenticated
  using (pharmacy_id in (select private.member_pharmacy_ids()));
create policy licences_insert on public.pharmacy_licences for insert to authenticated
  with check (pharmacy_id in (select private.member_pharmacy_ids(array['owner', 'manager'])));
create policy licences_update on public.pharmacy_licences for update to authenticated
  using (pharmacy_id in (select private.member_pharmacy_ids(array['owner', 'manager'])))
  with check (pharmacy_id in (select private.member_pharmacy_ids(array['owner', 'manager'])));

create policy pharmacists_select on public.pharmacists for select to authenticated
  using (pharmacy_id in (select private.member_pharmacy_ids()));
create policy pharmacists_insert on public.pharmacists for insert to authenticated
  with check (pharmacy_id in (select private.member_pharmacy_ids(array['owner', 'manager'])));
create policy pharmacists_update on public.pharmacists for update to authenticated
  using (pharmacy_id in (select private.member_pharmacy_ids(array['owner', 'manager'])))
  with check (pharmacy_id in (select private.member_pharmacy_ids(array['owner', 'manager'])));

create policy documents_select on public.uploaded_documents for select to authenticated
  using (pharmacy_id in (select private.member_pharmacy_ids()));
create policy documents_insert on public.uploaded_documents for insert to authenticated
  with check (pharmacy_id in (select private.member_pharmacy_ids(array['owner', 'manager'])) and not is_public);
-- Only the owner may authorise public release of a document.
create policy documents_update on public.uploaded_documents for update to authenticated
  using (pharmacy_id in (select private.member_pharmacy_ids(array['owner', 'manager'])))
  with check (pharmacy_id in (select private.member_pharmacy_ids(array['owner', 'manager']))
              and (not is_public or pharmacy_id in (select private.member_pharmacy_ids(array['owner']))));

-- ---------------------------------------------------------------------------
-- Inventory drafts and medicines: all roles may edit the private draft.
-- ---------------------------------------------------------------------------
grant select, insert, delete on public.medicines, public.inventory_drafts to authenticated;
grant update (name, generic_name, brand_name, manufacturer, strength, dosage_form, pack_size, archived_at)
  on public.medicines to authenticated;
-- last_import_job_id is deliberately not updatable by clients.
grant update (medicine_id, batch_number, expiry_date, quantity, stock_unit, availability, mrp_paise, selling_price_paise,
              purchase_price_paise, ptr_paise, ptc_paise, price_unit, updated_by)
  on public.inventory_drafts to authenticated;

create policy medicines_select on public.medicines for select to authenticated
  using (pharmacy_id in (select private.member_pharmacy_ids()));
create policy medicines_insert on public.medicines for insert to authenticated
  with check (pharmacy_id in (select private.member_pharmacy_ids()));
create policy medicines_update on public.medicines for update to authenticated
  using (pharmacy_id in (select private.member_pharmacy_ids()))
  with check (pharmacy_id in (select private.member_pharmacy_ids()));
create policy medicines_delete on public.medicines for delete to authenticated
  using (pharmacy_id in (select private.member_pharmacy_ids(array['owner', 'manager'])));

create policy drafts_select on public.inventory_drafts for select to authenticated
  using (pharmacy_id in (select private.member_pharmacy_ids()));
create policy drafts_insert on public.inventory_drafts for insert to authenticated
  with check (pharmacy_id in (select private.member_pharmacy_ids()) and last_import_job_id is null);
create policy drafts_update on public.inventory_drafts for update to authenticated
  using (pharmacy_id in (select private.member_pharmacy_ids()))
  with check (pharmacy_id in (select private.member_pharmacy_ids()));
create policy drafts_delete on public.inventory_drafts for delete to authenticated
  using (pharmacy_id in (select private.member_pharmacy_ids()));

-- ---------------------------------------------------------------------------
-- Snapshots and published rows: read-only for members; written only by the
-- security-definer publication functions.
-- ---------------------------------------------------------------------------
grant select on public.inventory_snapshots, public.published_inventory, public.price_records to authenticated;
create policy snapshots_select on public.inventory_snapshots for select to authenticated
  using (pharmacy_id in (select private.member_pharmacy_ids()));
create policy published_select on public.published_inventory for select to authenticated
  using (pharmacy_id in (select private.member_pharmacy_ids()));
create policy price_records_select on public.price_records for select to authenticated
  using (pharmacy_id in (select private.member_pharmacy_ids(array['owner', 'manager'])));

-- ---------------------------------------------------------------------------
-- Import jobs: owner/manager create and stage; state changes via functions.
-- ---------------------------------------------------------------------------
grant select, insert on public.import_jobs, public.import_job_rows to authenticated;
grant update (status, mode, column_mapping, cancelled_at, error_message, total_rows) on public.import_jobs to authenticated;
grant update (data, status, errors, action) on public.import_job_rows to authenticated;
grant delete on public.import_job_rows to authenticated;

create policy import_jobs_select on public.import_jobs for select to authenticated
  using (pharmacy_id in (select private.member_pharmacy_ids(array['owner', 'manager'])));
create policy import_jobs_insert on public.import_jobs for insert to authenticated
  with check (pharmacy_id in (select private.member_pharmacy_ids(array['owner', 'manager']))
              and created_by = (select auth.uid()) and status = 'uploaded');
-- Applied jobs are immutable; 'applied' can only be set by apply_import_job().
create policy import_jobs_update on public.import_jobs for update to authenticated
  using (pharmacy_id in (select private.member_pharmacy_ids(array['owner', 'manager'])) and status in ('uploaded', 'validated'))
  with check (pharmacy_id in (select private.member_pharmacy_ids(array['owner', 'manager'])) and status in ('uploaded', 'validated', 'cancelled', 'failed'));

create policy import_rows_select on public.import_job_rows for select to authenticated
  using (pharmacy_id in (select private.member_pharmacy_ids(array['owner', 'manager'])));
create policy import_rows_insert on public.import_job_rows for insert to authenticated
  with check (pharmacy_id in (select private.member_pharmacy_ids(array['owner', 'manager'])));
create policy import_rows_update on public.import_job_rows for update to authenticated
  using (pharmacy_id in (select private.member_pharmacy_ids(array['owner', 'manager'])))
  with check (pharmacy_id in (select private.member_pharmacy_ids(array['owner', 'manager'])));
create policy import_rows_delete on public.import_job_rows for delete to authenticated
  using (pharmacy_id in (select private.member_pharmacy_ids(array['owner', 'manager'])));

-- ---------------------------------------------------------------------------
-- Audit logs: append-only, readable by owner/manager. No insert/update/delete
-- privileges for any client role: rows are written by definer triggers.
-- ---------------------------------------------------------------------------
grant select on public.audit_logs to authenticated;
create policy audit_select on public.audit_logs for select to authenticated
  using (pharmacy_id in (select private.member_pharmacy_ids(array['owner', 'manager'])));

-- ---------------------------------------------------------------------------
-- RPC functions callable by signed-in users (each checks role internally).
-- ---------------------------------------------------------------------------
grant execute on function public.inventory_publish_preview(uuid) to authenticated;
grant execute on function public.inventory_draft_diff(uuid, text, integer, integer) to authenticated;
grant execute on function public.publish_inventory(uuid, text, text) to authenticated;
grant execute on function public.reconfirm_inventory(uuid, text) to authenticated;
grant execute on function public.restore_inventory_snapshot(uuid, uuid, text) to authenticated;
grant execute on function public.reset_draft_to_published(uuid) to authenticated;
grant execute on function public.classify_import_job(uuid) to authenticated;
grant execute on function public.apply_import_job(uuid) to authenticated;
grant execute on function public.admin_dashboard_stats(uuid) to authenticated;
grant execute on function public.rate_limit_hit(text, text) to anon, authenticated;

-- Service role (server-side scripts only) keeps full access.
grant all on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- =============================================================================
-- Functions and triggers: membership helpers, audit, draft revision tracking,
-- price history, atomic publication, reconfirmation, restore, import apply.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Membership helpers (evaluated once per statement when used via sub-select)
-- -----------------------------------------------------------------------------
create or replace function private.member_pharmacy_ids(p_roles text[] default null)
returns setof uuid language sql stable security definer set search_path = '' as $$
  select pu.pharmacy_id
  from public.pharmacy_users pu
  where pu.user_id = (select auth.uid())
    and (p_roles is null or pu.role = any (p_roles))
$$;

create or replace function private.has_role(p_pharmacy_id uuid, p_roles text[] default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.pharmacy_users pu
    where pu.pharmacy_id = p_pharmacy_id
      and pu.user_id = (select auth.uid())
      and (p_roles is null or pu.role = any (p_roles))
  )
$$;

create or replace function private.require_role(p_pharmacy_id uuid, p_roles text[])
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or not private.has_role(p_pharmacy_id, p_roles) then
    raise exception 'not authorised for this pharmacy' using errcode = '42501';
  end if;
end $$;

create or replace function private.actor_name(p_pharmacy_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select pu.display_name from public.pharmacy_users pu
  where pu.pharmacy_id = p_pharmacy_id and pu.user_id = (select auth.uid())
$$;

-- -----------------------------------------------------------------------------
-- Generic triggers
-- -----------------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create or replace function private.forbid_pharmacy_change()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.pharmacy_id is distinct from old.pharmacy_id then
    raise exception 'pharmacy_id cannot be changed' using errcode = '42501';
  end if;
  return new;
end $$;

-- Row-level audit. TG_ARGV lists columns to ignore when deciding whether an
-- UPDATE is worth logging (and they are stripped from the stored payload).
create or replace function private.audit_row_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_ignore text[] := coalesce(tg_argv::text[], '{}'::text[]) || array['updated_at'];
  v_old jsonb;
  v_new jsonb;
  v_pharmacy uuid;
  v_entity uuid;
begin
  if tg_op in ('UPDATE', 'DELETE') then v_old := to_jsonb(old) - v_ignore; end if;
  if tg_op in ('UPDATE', 'INSERT') then v_new := to_jsonb(new) - v_ignore; end if;
  if tg_op = 'UPDATE' and v_old = v_new then
    return new;
  end if;
  v_pharmacy := coalesce(v_new ->> 'pharmacy_id', v_old ->> 'pharmacy_id',
                         case when tg_table_name = 'pharmacies' then coalesce(v_new ->> 'id', v_old ->> 'id') end)::uuid;
  v_entity := coalesce(v_new ->> 'id', v_old ->> 'id')::uuid;
  -- Deleting a whole pharmacy cascades to its rows. Child deletions are not logged
  -- individually; the pharmacy deletion itself is kept as a platform-level record
  -- (pharmacy_id null, visible only to the operator).
  if tg_op = 'DELETE' and v_pharmacy is not null
     and not exists (select 1 from public.pharmacies p where p.id = v_pharmacy) then
    if tg_table_name <> 'pharmacies' then
      return old;
    end if;
    v_pharmacy := null;
  end if;
  insert into public.audit_logs (pharmacy_id, actor_id, actor_role, action, entity_type, entity_id, old_data, new_data)
  values (v_pharmacy, (select auth.uid()),
          coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', current_user),
          tg_table_name || '.' || lower(tg_op), tg_table_name, v_entity, v_old, v_new);
  return coalesce(new, old);
end $$;

-- Bump pharmacies.draft_revision whenever draft inventory changes (statement level).
create or replace function private.bump_draft_revision_new()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.pharmacies p set draft_revision = p.draft_revision + 1
  where p.id in (select distinct pharmacy_id from new_rows);
  return null;
end $$;

create or replace function private.bump_draft_revision_old()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.pharmacies p set draft_revision = p.draft_revision + 1
  where p.id in (select distinct pharmacy_id from old_rows);
  return null;
end $$;

-- Price history: one record whenever any price field of a draft line changes.
create or replace function private.record_price_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and
     (old.mrp_paise, old.selling_price_paise, old.purchase_price_paise, old.ptr_paise, old.ptc_paise, old.price_unit)
     is not distinct from
     (new.mrp_paise, new.selling_price_paise, new.purchase_price_paise, new.ptr_paise, new.ptc_paise, new.price_unit) then
    return new;
  end if;
  if tg_op = 'INSERT' and coalesce(new.mrp_paise, new.selling_price_paise, new.purchase_price_paise,
                                   new.ptr_paise, new.ptc_paise) is null then
    return new;
  end if;
  insert into public.price_records (pharmacy_id, draft_id, medicine_id, batch_number, mrp_paise, selling_price_paise,
                                    purchase_price_paise, ptr_paise, ptc_paise, price_unit, source, recorded_by)
  values (new.pharmacy_id, new.id, new.medicine_id, new.batch_number, new.mrp_paise, new.selling_price_paise,
          new.purchase_price_paise, new.ptr_paise, new.ptc_paise, new.price_unit,
          case when new.last_import_job_id is not null and tg_op = 'INSERT' then 'import'
               when new.last_import_job_id is distinct from (case when tg_op = 'UPDATE' then old.last_import_job_id end) then 'import'
               else 'manual' end,
          (select auth.uid()));
  return new;
end $$;

-- Create settings rows automatically for each new pharmacy.
create or replace function private.init_pharmacy_rows()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.pharmacy_settings (pharmacy_id, public_inventory_fields, show_price_list)
  values (new.id,
          case when new.pharmacy_type = 'hospital'
               then array['generic_name','brand_name','manufacturer','strength','dosage_form','pack_size',
                          'mrp','selling_price','purchase_price','ptr','ptc']::text[]
               else array['generic_name','brand_name','manufacturer','strength','dosage_form','pack_size','mrp']::text[] end,
          new.pharmacy_type = 'hospital')
  on conflict (pharmacy_id) do nothing;
  insert into public.reminder_settings (pharmacy_id) values (new.id) on conflict (pharmacy_id) do nothing;
  return new;
end $$;

-- -----------------------------------------------------------------------------
-- Trigger wiring
-- -----------------------------------------------------------------------------
create trigger pharmacies_updated_at before update on public.pharmacies for each row execute function private.set_updated_at();
create trigger pharmacies_init after insert on public.pharmacies for each row execute function private.init_pharmacy_rows();
create trigger pharmacies_audit after insert or update or delete on public.pharmacies
  for each row execute function private.audit_row_change('draft_revision', 'published_revision', 'current_snapshot_id');

do $$
declare t text;
begin
  foreach t in array array['pharmacy_users','pharmacy_settings','reminder_settings','uploaded_documents',
                           'pharmacy_licences','pharmacists','medicines','inventory_drafts','import_jobs']
  loop
    execute format('create trigger %I before update on public.%I for each row execute function private.set_updated_at()', t || '_updated_at', t);
    execute format('create trigger %I before update on public.%I for each row execute function private.forbid_pharmacy_change()', t || '_tenant_lock', t);
  end loop;
  foreach t in array array['pharmacy_users','pharmacy_settings','reminder_settings','uploaded_documents',
                           'pharmacy_licences','pharmacists','pharmacy_domains']
  loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function private.audit_row_change()', t || '_audit', t);
  end loop;
end $$;

create trigger import_job_rows_tenant_lock before update on public.import_job_rows
  for each row execute function private.forbid_pharmacy_change();

create trigger inventory_drafts_rev_ins after insert on public.inventory_drafts
  referencing new table as new_rows for each statement execute function private.bump_draft_revision_new();
create trigger inventory_drafts_rev_upd after update on public.inventory_drafts
  referencing new table as new_rows for each statement execute function private.bump_draft_revision_new();
create trigger inventory_drafts_rev_del after delete on public.inventory_drafts
  referencing old table as old_rows for each statement execute function private.bump_draft_revision_old();
create trigger medicines_rev_upd after update on public.medicines
  referencing new table as new_rows for each statement execute function private.bump_draft_revision_new();
create trigger medicines_rev_del after delete on public.medicines
  referencing old table as old_rows for each statement execute function private.bump_draft_revision_old();

create trigger inventory_drafts_price_history after insert or update on public.inventory_drafts
  for each row execute function private.record_price_change();

-- -----------------------------------------------------------------------------
-- Inventory hashing / availability helpers
-- -----------------------------------------------------------------------------
create or replace function private.resolve_availability(p_override text, p_quantity numeric, p_low integer)
returns text language sql immutable parallel safe set search_path = '' as $$
  select case
    when p_override <> 'auto' then p_override
    when p_quantity is null then 'unknown'
    when p_quantity = 0 then 'out_of_stock'
    when p_quantity <= p_low then 'low_stock'
    else 'in_stock'
  end
$$;

create or replace function private.inventory_row_hash(
  p_name text, p_generic text, p_brand text, p_mfr text, p_strength text, p_form text, p_pack text,
  p_batch text, p_expiry date, p_qty numeric, p_unit text, p_availability text,
  p_mrp bigint, p_sp bigint, p_pp bigint, p_ptr bigint, p_ptc bigint, p_price_unit text)
returns text language sql immutable parallel safe set search_path = '' as $$
  select md5(concat_ws(chr(31), p_name, p_generic, p_brand, p_mfr, p_strength, p_form, p_pack, p_batch,
                       p_expiry::text, p_qty::text, p_unit, p_availability, p_mrp::text, p_sp::text,
                       p_pp::text, p_ptr::text, p_ptc::text, p_price_unit))
$$;

-- Draft rows in published shape (used by publish, preview and diff).
create or replace function private.draft_rows(p_pharmacy_id uuid)
returns table (
  draft_id uuid, medicine_id uuid, medicine_name text, generic_name text, brand_name text, manufacturer text,
  strength text, dosage_form text, pack_size text, batch_number text, expiry_date date, quantity numeric,
  stock_unit text, availability text, mrp_paise bigint, selling_price_paise bigint, purchase_price_paise bigint,
  ptr_paise bigint, ptc_paise bigint, price_unit text, source_updated_at timestamptz, row_hash text, search_text text)
language sql stable security definer set search_path = '' as $$
  select d.id, m.id, m.name, m.generic_name, m.brand_name, m.manufacturer, m.strength, m.dosage_form, m.pack_size,
         d.batch_number, d.expiry_date, d.quantity, d.stock_unit,
         private.resolve_availability(d.availability, d.quantity, s.low_stock_threshold),
         d.mrp_paise, d.selling_price_paise, d.purchase_price_paise, d.ptr_paise, d.ptc_paise, d.price_unit,
         greatest(d.updated_at, m.updated_at),
         private.inventory_row_hash(m.name, m.generic_name, m.brand_name, m.manufacturer, m.strength, m.dosage_form,
           m.pack_size, d.batch_number, d.expiry_date, d.quantity, d.stock_unit,
           private.resolve_availability(d.availability, d.quantity, s.low_stock_threshold),
           d.mrp_paise, d.selling_price_paise, d.purchase_price_paise, d.ptr_paise, d.ptc_paise, d.price_unit),
         m.search_text
  from public.inventory_drafts d
  join public.medicines m on m.id = d.medicine_id and m.pharmacy_id = d.pharmacy_id
  join public.pharmacy_settings s on s.pharmacy_id = d.pharmacy_id
  where d.pharmacy_id = p_pharmacy_id and m.archived_at is null
$$;

-- -----------------------------------------------------------------------------
-- Publication preview: counts of additions/removals/changes and data issues.
-- -----------------------------------------------------------------------------
create or replace function public.inventory_publish_preview(p_pharmacy_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_ph public.pharmacies;
  v_data_snapshot uuid;
  v_result jsonb;
begin
  perform private.require_role(p_pharmacy_id, array['owner', 'manager', 'staff']);
  select * into v_ph from public.pharmacies where id = p_pharmacy_id;
  select s.data_snapshot_id into v_data_snapshot from public.inventory_snapshots s where s.id = v_ph.current_snapshot_id;

  with d as (select * from private.draft_rows(p_pharmacy_id)),
       p as (select * from public.published_inventory where snapshot_id = v_data_snapshot)
  select jsonb_build_object(
    'draft_count', (select count(*) from d),
    'published_count', (select count(*) from p),
    'added', (select count(*) from d where not exists (select 1 from p where p.draft_id = d.draft_id)),
    'removed', (select count(*) from p where not exists (select 1 from d where d.draft_id = p.draft_id)),
    'changed', (select count(*) from d join p on p.draft_id = d.draft_id where p.row_hash <> d.row_hash),
    'in_stock', (select count(*) from d where availability = 'in_stock'),
    'low_stock', (select count(*) from d where availability = 'low_stock'),
    'out_of_stock', (select count(*) from d where availability = 'out_of_stock'),
    'unknown', (select count(*) from d where availability = 'unknown'),
    'expired', (select count(*) from d where expiry_date < (now() at time zone 'Asia/Kolkata')::date),
    'missing_mrp', (select count(*) from d where mrp_paise is null),
    'missing_price_unit', (select count(*) from d where price_unit is null and
                            coalesce(selling_price_paise, purchase_price_paise, ptr_paise, ptc_paise) is not null),
    'purchase_above_mrp', (select count(*) from d where purchase_price_paise > mrp_paise),
    'selling_above_mrp', (select count(*) from d where selling_price_paise > mrp_paise),
    'has_unpublished_changes', v_ph.draft_revision <> v_ph.published_revision,
    'draft_revision', v_ph.draft_revision,
    'current_snapshot_id', v_ph.current_snapshot_id
  ) into v_result;
  return v_result;
end $$;

-- Paged list of differences between draft and currently published inventory.
create or replace function public.inventory_draft_diff(
  p_pharmacy_id uuid, p_change text default null, p_limit integer default 50, p_offset integer default 0)
returns table (change text, draft_id uuid, medicine_name text, strength text, batch_number text,
               old_quantity numeric, new_quantity numeric, old_availability text, new_availability text,
               old_mrp_paise bigint, new_mrp_paise bigint, old_selling_price_paise bigint, new_selling_price_paise bigint)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_data_snapshot uuid;
begin
  perform private.require_role(p_pharmacy_id, array['owner', 'manager', 'staff']);
  select s.data_snapshot_id into v_data_snapshot
  from public.pharmacies ph join public.inventory_snapshots s on s.id = ph.current_snapshot_id
  where ph.id = p_pharmacy_id;

  return query
  with d as (select * from private.draft_rows(p_pharmacy_id)),
       p as (select * from public.published_inventory pi where pi.snapshot_id = v_data_snapshot),
       diff as (
         select 'added'::text as change, d.draft_id, d.medicine_name, d.strength, d.batch_number,
                null::numeric as oq, d.quantity as nq, null::text as oa, d.availability as na,
                null::bigint as om, d.mrp_paise as nm, null::bigint as os, d.selling_price_paise as ns
         from d where not exists (select 1 from p where p.draft_id = d.draft_id)
         union all
         select 'removed', p.draft_id, p.medicine_name, p.strength, p.batch_number,
                p.quantity, null, p.availability, null, p.mrp_paise, null, p.selling_price_paise, null
         from p where not exists (select 1 from d where d.draft_id = p.draft_id)
         union all
         select 'changed', d.draft_id, d.medicine_name, d.strength, d.batch_number,
                p.quantity, d.quantity, p.availability, d.availability, p.mrp_paise, d.mrp_paise,
                p.selling_price_paise, d.selling_price_paise
         from d join p on p.draft_id = d.draft_id where p.row_hash <> d.row_hash
       )
  select diff.change, diff.draft_id, diff.medicine_name, diff.strength, diff.batch_number,
         diff.oq, diff.nq, diff.oa, diff.na, diff.om, diff.nm, diff.os, diff.ns
  from diff
  where p_change is null or diff.change = p_change
  order by diff.change, diff.medicine_name, diff.batch_number
  limit least(greatest(p_limit, 1), 500) offset greatest(p_offset, 0);
end $$;

-- -----------------------------------------------------------------------------
-- Atomic publication. Runs as one transaction: either the whole new snapshot
-- becomes current, or nothing changes and the previous snapshot stays live.
-- -----------------------------------------------------------------------------
create or replace function public.publish_inventory(p_pharmacy_id uuid, p_confirmation text, p_notes text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_ph public.pharmacies;
  v_prev public.inventory_snapshots;
  v_id uuid := gen_random_uuid();
  v_snapshot public.inventory_snapshots;
begin
  perform private.require_role(p_pharmacy_id, array['owner', 'manager']);
  if p_confirmation is null or char_length(btrim(p_confirmation)) < 10 then
    raise exception 'owner confirmation is required' using errcode = '22023';
  end if;

  -- Serialise publications for this pharmacy.
  select * into v_ph from public.pharmacies where id = p_pharmacy_id for update;
  select * into v_prev from public.inventory_snapshots where id = v_ph.current_snapshot_id;

  if not exists (select 1 from private.draft_rows(p_pharmacy_id)) then
    raise exception 'draft inventory is empty; nothing to publish' using errcode = '22023';
  end if;

  insert into public.inventory_snapshots (id, pharmacy_id, kind, data_snapshot_id, previous_snapshot_id, published_by,
                                          published_by_name, draft_revision, confirmation_text, notes)
  values (v_id, p_pharmacy_id, 'publication', v_id, v_prev.id, (select auth.uid()),
          private.actor_name(p_pharmacy_id), v_ph.draft_revision, btrim(p_confirmation), nullif(btrim(p_notes), ''));

  insert into public.published_inventory (snapshot_id, pharmacy_id, draft_id, medicine_id, medicine_name, generic_name,
    brand_name, manufacturer, strength, dosage_form, pack_size, batch_number, expiry_date, quantity, stock_unit,
    availability, mrp_paise, selling_price_paise, purchase_price_paise, ptr_paise, ptc_paise, price_unit,
    source_updated_at, row_hash, search_text)
  select v_id, p_pharmacy_id, d.draft_id, d.medicine_id, d.medicine_name, d.generic_name, d.brand_name, d.manufacturer,
         d.strength, d.dosage_form, d.pack_size, d.batch_number, d.expiry_date, d.quantity, d.stock_unit,
         d.availability, d.mrp_paise, d.selling_price_paise, d.purchase_price_paise, d.ptr_paise, d.ptc_paise,
         d.price_unit, d.source_updated_at, d.row_hash, d.search_text
  from private.draft_rows(p_pharmacy_id) d;

  update public.inventory_snapshots s set
    record_count       = c.total,
    in_stock_count     = c.in_stock,
    low_stock_count    = c.low_stock,
    out_of_stock_count = c.out_of_stock,
    unknown_count      = c.unknown,
    added_count        = c.added,
    removed_count      = c.removed,
    changed_count      = c.changed
  from (
    select
      (select count(*) from public.published_inventory n where n.snapshot_id = v_id) as total,
      (select count(*) from public.published_inventory n where n.snapshot_id = v_id and n.availability = 'in_stock') as in_stock,
      (select count(*) from public.published_inventory n where n.snapshot_id = v_id and n.availability = 'low_stock') as low_stock,
      (select count(*) from public.published_inventory n where n.snapshot_id = v_id and n.availability = 'out_of_stock') as out_of_stock,
      (select count(*) from public.published_inventory n where n.snapshot_id = v_id and n.availability = 'unknown') as unknown,
      (select count(*) from public.published_inventory n where n.snapshot_id = v_id and not exists (
         select 1 from public.published_inventory o where o.snapshot_id = v_prev.data_snapshot_id and o.draft_id = n.draft_id)) as added,
      (select count(*) from public.published_inventory o where o.snapshot_id = v_prev.data_snapshot_id and not exists (
         select 1 from public.published_inventory n where n.snapshot_id = v_id and n.draft_id = o.draft_id)) as removed,
      (select count(*) from public.published_inventory n join public.published_inventory o
         on o.snapshot_id = v_prev.data_snapshot_id and o.draft_id = n.draft_id
       where n.snapshot_id = v_id and o.row_hash <> n.row_hash) as changed
  ) c
  where s.id = v_id
  returning s.* into v_snapshot;

  update public.pharmacies
     set current_snapshot_id = v_id, published_revision = v_ph.draft_revision
   where id = p_pharmacy_id;

  insert into public.audit_logs (pharmacy_id, actor_id, actor_role, action, entity_type, entity_id, summary, old_data, new_data)
  values (p_pharmacy_id, (select auth.uid()), 'authenticated', 'inventory.publish', 'inventory_snapshots', v_id,
          format('Published %s stock records (%s added, %s removed, %s changed)',
                 v_snapshot.record_count, v_snapshot.added_count, v_snapshot.removed_count, v_snapshot.changed_count),
          case when v_prev.id is null then null else jsonb_build_object('snapshot_id', v_prev.id, 'record_count', v_prev.record_count) end,
          jsonb_build_object('snapshot_id', v_id, 'record_count', v_snapshot.record_count,
                             'confirmation', btrim(p_confirmation), 'notes', p_notes));
  return v_id;
end $$;

-- -----------------------------------------------------------------------------
-- Weekly reconfirmation: owner reviewed stock and confirms no changes needed.
-- Only allowed when the draft is identical to the currently published list.
-- -----------------------------------------------------------------------------
create or replace function public.reconfirm_inventory(p_pharmacy_id uuid, p_confirmation text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_ph public.pharmacies;
  v_cur public.inventory_snapshots;
  v_id uuid := gen_random_uuid();
begin
  perform private.require_role(p_pharmacy_id, array['owner', 'manager']);
  if p_confirmation is null or char_length(btrim(p_confirmation)) < 10 then
    raise exception 'owner confirmation is required' using errcode = '22023';
  end if;
  select * into v_ph from public.pharmacies where id = p_pharmacy_id for update;
  select * into v_cur from public.inventory_snapshots where id = v_ph.current_snapshot_id;
  if v_cur.id is null then
    raise exception 'no published inventory to reconfirm; publish first' using errcode = '22023';
  end if;
  if v_ph.draft_revision <> v_ph.published_revision then
    raise exception 'draft has unpublished changes; publish them instead of reconfirming' using errcode = '22023';
  end if;

  insert into public.inventory_snapshots (id, pharmacy_id, kind, data_snapshot_id, previous_snapshot_id, published_by,
    published_by_name, record_count, in_stock_count, low_stock_count, out_of_stock_count, unknown_count,
    draft_revision, confirmation_text)
  values (v_id, p_pharmacy_id, 'reconfirmation', v_cur.data_snapshot_id, v_cur.id, (select auth.uid()),
          private.actor_name(p_pharmacy_id), v_cur.record_count, v_cur.in_stock_count, v_cur.low_stock_count,
          v_cur.out_of_stock_count, v_cur.unknown_count, v_ph.draft_revision, btrim(p_confirmation));

  update public.pharmacies set current_snapshot_id = v_id where id = p_pharmacy_id;

  insert into public.audit_logs (pharmacy_id, actor_id, actor_role, action, entity_type, entity_id, summary, new_data)
  values (p_pharmacy_id, (select auth.uid()), 'authenticated', 'inventory.reconfirm', 'inventory_snapshots', v_id,
          format('Reconfirmed %s published stock records without changes', v_cur.record_count),
          jsonb_build_object('snapshot_id', v_id, 'data_snapshot_id', v_cur.data_snapshot_id,
                             'confirmation', btrim(p_confirmation)));
  return v_id;
end $$;

-- -----------------------------------------------------------------------------
-- Restore a previous published snapshot as the live list (owner only).
-- -----------------------------------------------------------------------------
create or replace function public.restore_inventory_snapshot(p_pharmacy_id uuid, p_snapshot_id uuid, p_confirmation text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_ph public.pharmacies;
  v_target public.inventory_snapshots;
  v_id uuid := gen_random_uuid();
begin
  perform private.require_role(p_pharmacy_id, array['owner']);
  if p_confirmation is null or char_length(btrim(p_confirmation)) < 10 then
    raise exception 'owner confirmation is required' using errcode = '22023';
  end if;
  select * into v_ph from public.pharmacies where id = p_pharmacy_id for update;
  select * into v_target from public.inventory_snapshots where id = p_snapshot_id and pharmacy_id = p_pharmacy_id;
  if v_target.id is null then
    raise exception 'snapshot not found' using errcode = 'P0002';
  end if;

  insert into public.inventory_snapshots (id, pharmacy_id, kind, data_snapshot_id, previous_snapshot_id, published_by,
    published_by_name, record_count, in_stock_count, low_stock_count, out_of_stock_count, unknown_count,
    draft_revision, confirmation_text)
  values (v_id, p_pharmacy_id, 'restore', v_target.data_snapshot_id, v_ph.current_snapshot_id, (select auth.uid()),
          private.actor_name(p_pharmacy_id), v_target.record_count, v_target.in_stock_count, v_target.low_stock_count,
          v_target.out_of_stock_count, v_target.unknown_count, v_ph.draft_revision, btrim(p_confirmation));

  -- Draft is no longer known to match the live list until it is reset or republished.
  update public.pharmacies set current_snapshot_id = v_id, published_revision = -1 where id = p_pharmacy_id;

  insert into public.audit_logs (pharmacy_id, actor_id, actor_role, action, entity_type, entity_id, summary, new_data)
  values (p_pharmacy_id, (select auth.uid()), 'authenticated', 'inventory.restore', 'inventory_snapshots', v_id,
          format('Restored stock list published at %s', v_target.published_at),
          jsonb_build_object('snapshot_id', v_id, 'restored_from', v_target.id, 'confirmation', btrim(p_confirmation)));
  return v_id;
end $$;

-- -----------------------------------------------------------------------------
-- Discard draft changes: rebuild the draft from the live published list.
-- -----------------------------------------------------------------------------
create or replace function public.reset_draft_to_published(p_pharmacy_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_ph public.pharmacies;
  v_data uuid;
  v_count integer;
begin
  perform private.require_role(p_pharmacy_id, array['owner', 'manager']);
  select * into v_ph from public.pharmacies where id = p_pharmacy_id for update;
  select s.data_snapshot_id into v_data from public.inventory_snapshots s where s.id = v_ph.current_snapshot_id;
  if v_data is null then
    raise exception 'no published inventory to restore the draft from' using errcode = '22023';
  end if;

  -- Re-create medicine identities that may have been archived or deleted.
  insert into public.medicines (pharmacy_id, name, generic_name, brand_name, manufacturer, strength, dosage_form, pack_size)
  select distinct on (private.medicine_identity_key(p.medicine_name, p.strength, p.manufacturer, p.pack_size))
         p_pharmacy_id, p.medicine_name, p.generic_name, p.brand_name, p.manufacturer, p.strength, p.dosage_form, p.pack_size
  from public.published_inventory p where p.snapshot_id = v_data
  on conflict (pharmacy_id, identity_key) do update
    set generic_name = excluded.generic_name, brand_name = excluded.brand_name,
        dosage_form = excluded.dosage_form, archived_at = null;

  delete from public.inventory_drafts where pharmacy_id = p_pharmacy_id;

  insert into public.inventory_drafts (id, pharmacy_id, medicine_id, batch_number, expiry_date, quantity, stock_unit,
    availability, mrp_paise, selling_price_paise, purchase_price_paise, ptr_paise, ptc_paise, price_unit, updated_by)
  select p.draft_id, p_pharmacy_id, m.id, p.batch_number, p.expiry_date, p.quantity, p.stock_unit,
         case when p.availability = 'unknown' then 'auto'
              when p.availability = private.resolve_availability('auto', p.quantity, s.low_stock_threshold) then 'auto'
              else p.availability end,
         p.mrp_paise, p.selling_price_paise, p.purchase_price_paise, p.ptr_paise, p.ptc_paise, p.price_unit,
         (select auth.uid())
  from public.published_inventory p
  join public.medicines m on m.pharmacy_id = p_pharmacy_id
       and m.identity_key = private.medicine_identity_key(p.medicine_name, p.strength, p.manufacturer, p.pack_size)
  join public.pharmacy_settings s on s.pharmacy_id = p_pharmacy_id
  where p.snapshot_id = v_data
  on conflict (medicine_id, batch_key) do nothing;
  get diagnostics v_count = row_count;

  update public.pharmacies set published_revision = draft_revision where id = p_pharmacy_id;

  insert into public.audit_logs (pharmacy_id, actor_id, actor_role, action, entity_type, summary)
  values (p_pharmacy_id, (select auth.uid()), 'authenticated', 'inventory.reset_draft', 'inventory_drafts',
          format('Draft reset to the live published list (%s records)', v_count));
  return v_count;
end $$;

-- -----------------------------------------------------------------------------
-- Import: classify staged rows (insert/update/unchanged) and compute removals.
-- Row data keys are produced by the application's validated normaliser.
-- -----------------------------------------------------------------------------
create or replace function private.import_field_changed(p_fields text[], p_field text, p_old text, p_new text)
returns boolean language sql immutable set search_path = '' as $$
  select p_field = any (p_fields) and p_old is distinct from p_new
$$;

create or replace function public.classify_import_job(p_job_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_job public.import_jobs;
  v_fields text[];
  v_result jsonb;
begin
  select * into v_job from public.import_jobs where id = p_job_id for update;
  if v_job.id is null then raise exception 'import job not found' using errcode = 'P0002'; end if;
  perform private.require_role(v_job.pharmacy_id, array['owner', 'manager']);
  if v_job.status not in ('uploaded', 'validated') then
    raise exception 'import job is %', v_job.status using errcode = '22023';
  end if;
  select array_agg(k) into v_fields from jsonb_object_keys(v_job.column_mapping) k;
  v_fields := coalesce(v_fields, '{}');

  with r as (
    select jr.id, jr.data,
           private.medicine_identity_key(jr.data->>'name', jr.data->>'strength', jr.data->>'manufacturer', jr.data->>'pack_size') as ikey,
           private.batch_key(jr.data->>'batch_number') as bkey
    from public.import_job_rows jr where jr.job_id = p_job_id and jr.status = 'valid'
  ), matched as (
    select r.id as row_id, m.id as medicine_id, d.id as draft_id, r.data, m.generic_name, m.brand_name, m.dosage_form,
           m.archived_at, d.expiry_date, d.quantity, d.stock_unit, d.availability, d.mrp_paise, d.selling_price_paise,
           d.purchase_price_paise, d.ptr_paise, d.ptc_paise, d.price_unit
    from r
    left join public.medicines m on m.pharmacy_id = v_job.pharmacy_id and m.identity_key = r.ikey
    left join public.inventory_drafts d on d.medicine_id = m.id and d.batch_key = r.bkey
  )
  update public.import_job_rows jr set action = case
      when mt.draft_id is null then 'insert'
      when mt.archived_at is not null
        or private.import_field_changed(v_fields, 'generic_name', mt.generic_name, mt.data->>'generic_name')
        or private.import_field_changed(v_fields, 'brand_name', mt.brand_name, mt.data->>'brand_name')
        or private.import_field_changed(v_fields, 'dosage_form', mt.dosage_form, mt.data->>'dosage_form')
        or private.import_field_changed(v_fields, 'expiry_date', mt.expiry_date::text, mt.data->>'expiry_date')
        or ('quantity' = any (v_fields) and mt.quantity is distinct from (mt.data->>'quantity')::numeric)
        or private.import_field_changed(v_fields, 'stock_unit', mt.stock_unit, mt.data->>'stock_unit')
        or ('availability' = any (v_fields) and mt.availability is distinct from coalesce(mt.data->>'availability', 'auto'))
        or ('mrp' = any (v_fields) and mt.mrp_paise is distinct from (mt.data->>'mrp_paise')::bigint)
        or ('selling_price' = any (v_fields) and mt.selling_price_paise is distinct from (mt.data->>'selling_price_paise')::bigint)
        or ('purchase_price' = any (v_fields) and mt.purchase_price_paise is distinct from (mt.data->>'purchase_price_paise')::bigint)
        or ('ptr' = any (v_fields) and mt.ptr_paise is distinct from (mt.data->>'ptr_paise')::bigint)
        or ('ptc' = any (v_fields) and mt.ptc_paise is distinct from (mt.data->>'ptc_paise')::bigint)
        or private.import_field_changed(v_fields, 'price_unit', mt.price_unit, mt.data->>'price_unit')
      then 'update'
      else 'unchanged' end
  from matched mt where jr.id = mt.row_id;

  update public.import_jobs j set
    status = 'validated',
    valid_rows = (select count(*) from public.import_job_rows where job_id = p_job_id and status = 'valid'),
    invalid_rows = (select count(*) from public.import_job_rows where job_id = p_job_id and status = 'invalid'),
    duplicate_rows = (select count(*) from public.import_job_rows where job_id = p_job_id and status = 'duplicate'),
    insert_count = (select count(*) from public.import_job_rows where job_id = p_job_id and action = 'insert'),
    update_count = (select count(*) from public.import_job_rows where job_id = p_job_id and action = 'update'),
    unchanged_count = (select count(*) from public.import_job_rows where job_id = p_job_id and action = 'unchanged'),
    remove_count = case when j.mode = 'full_replace' then (
      select count(*) from public.inventory_drafts d
      join public.medicines m on m.id = d.medicine_id
      where d.pharmacy_id = v_job.pharmacy_id
        and not exists (
          select 1 from public.import_job_rows jr
          where jr.job_id = p_job_id and jr.status = 'valid'
            and private.medicine_identity_key(jr.data->>'name', jr.data->>'strength', jr.data->>'manufacturer', jr.data->>'pack_size') = m.identity_key
            and private.batch_key(jr.data->>'batch_number') = d.batch_key)) else 0 end
  where j.id = p_job_id
  returning jsonb_build_object('valid', valid_rows, 'invalid', invalid_rows, 'duplicate', duplicate_rows,
                               'insert', insert_count, 'update', update_count, 'unchanged', unchanged_count,
                               'remove', remove_count) into v_result;
  return v_result;
end $$;

-- Apply a validated import job to the DRAFT inventory (never to the public list).
create or replace function public.apply_import_job(p_job_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_job public.import_jobs;
  v_f text[];
  v_removed integer := 0;
  v_upserted integer := 0;
begin
  select * into v_job from public.import_jobs where id = p_job_id for update;
  if v_job.id is null then raise exception 'import job not found' using errcode = 'P0002'; end if;
  perform private.require_role(v_job.pharmacy_id, array['owner', 'manager']);
  if v_job.status <> 'validated' then
    raise exception 'import job must be validated before applying (status: %)', v_job.status using errcode = '22023';
  end if;
  if v_job.valid_rows = 0 then
    raise exception 'import has no valid rows' using errcode = '22023';
  end if;
  select coalesce(array_agg(k), '{}') into v_f from jsonb_object_keys(v_job.column_mapping) k;

  -- 1. Medicine identities (only mapped columns overwrite existing values).
  insert into public.medicines (pharmacy_id, name, generic_name, brand_name, manufacturer, strength, dosage_form, pack_size)
  select distinct on (ikey) v_job.pharmacy_id, data->>'name', data->>'generic_name', data->>'brand_name',
         data->>'manufacturer', data->>'strength', data->>'dosage_form', data->>'pack_size'
  from (select jr.data, private.medicine_identity_key(jr.data->>'name', jr.data->>'strength', jr.data->>'manufacturer',
               jr.data->>'pack_size') as ikey, jr.row_number
        from public.import_job_rows jr where jr.job_id = p_job_id and jr.status = 'valid') x
  order by ikey, row_number
  on conflict (pharmacy_id, identity_key) do update set
    generic_name = case when 'generic_name' = any (v_f) then excluded.generic_name else public.medicines.generic_name end,
    brand_name   = case when 'brand_name' = any (v_f) then excluded.brand_name else public.medicines.brand_name end,
    dosage_form  = case when 'dosage_form' = any (v_f) then excluded.dosage_form else public.medicines.dosage_form end,
    archived_at  = null;

  -- 2. Stock lines.
  insert into public.inventory_drafts (pharmacy_id, medicine_id, batch_number, expiry_date, quantity, stock_unit, availability,
    mrp_paise, selling_price_paise, purchase_price_paise, ptr_paise, ptc_paise, price_unit, last_import_job_id, updated_by)
  select distinct on (m.id, private.batch_key(jr.data->>'batch_number'))
         v_job.pharmacy_id, m.id, nullif(jr.data->>'batch_number', ''), (jr.data->>'expiry_date')::date,
         (jr.data->>'quantity')::numeric, jr.data->>'stock_unit', coalesce(jr.data->>'availability', 'auto'),
         (jr.data->>'mrp_paise')::bigint, (jr.data->>'selling_price_paise')::bigint, (jr.data->>'purchase_price_paise')::bigint,
         (jr.data->>'ptr_paise')::bigint, (jr.data->>'ptc_paise')::bigint, jr.data->>'price_unit', p_job_id, (select auth.uid())
  from public.import_job_rows jr
  join public.medicines m on m.pharmacy_id = v_job.pharmacy_id
   and m.identity_key = private.medicine_identity_key(jr.data->>'name', jr.data->>'strength', jr.data->>'manufacturer', jr.data->>'pack_size')
  where jr.job_id = p_job_id and jr.status = 'valid'
  order by m.id, private.batch_key(jr.data->>'batch_number'), jr.row_number
  on conflict (medicine_id, batch_key) do update set
    expiry_date          = case when 'expiry_date' = any (v_f) then excluded.expiry_date else public.inventory_drafts.expiry_date end,
    quantity             = case when 'quantity' = any (v_f) then excluded.quantity else public.inventory_drafts.quantity end,
    stock_unit           = case when 'stock_unit' = any (v_f) then excluded.stock_unit else public.inventory_drafts.stock_unit end,
    availability         = case when 'availability' = any (v_f) then excluded.availability else public.inventory_drafts.availability end,
    mrp_paise            = case when 'mrp' = any (v_f) then excluded.mrp_paise else public.inventory_drafts.mrp_paise end,
    selling_price_paise  = case when 'selling_price' = any (v_f) then excluded.selling_price_paise else public.inventory_drafts.selling_price_paise end,
    purchase_price_paise = case when 'purchase_price' = any (v_f) then excluded.purchase_price_paise else public.inventory_drafts.purchase_price_paise end,
    ptr_paise            = case when 'ptr' = any (v_f) then excluded.ptr_paise else public.inventory_drafts.ptr_paise end,
    ptc_paise            = case when 'ptc' = any (v_f) then excluded.ptc_paise else public.inventory_drafts.ptc_paise end,
    price_unit           = case when 'price_unit' = any (v_f) then excluded.price_unit else public.inventory_drafts.price_unit end,
    last_import_job_id   = excluded.last_import_job_id,
    updated_by           = excluded.updated_by;
  get diagnostics v_upserted = row_count;

  -- 3. Full replacement removes draft lines that are absent from the file.
  if v_job.mode = 'full_replace' then
    delete from public.inventory_drafts d
    where d.pharmacy_id = v_job.pharmacy_id and d.last_import_job_id is distinct from p_job_id;
    get diagnostics v_removed = row_count;
  end if;

  update public.import_jobs set status = 'applied', applied_at = now(), remove_count = v_removed where id = p_job_id;
  -- Staged raw rows are no longer needed once applied; keep only invalid rows for the error report.
  delete from public.import_job_rows where job_id = p_job_id and status = 'valid';

  insert into public.audit_logs (pharmacy_id, actor_id, actor_role, action, entity_type, entity_id, summary, new_data)
  values (v_job.pharmacy_id, (select auth.uid()), 'authenticated', 'inventory.import_applied', 'import_jobs', p_job_id,
          format('Applied %s import of %s to draft: %s rows written, %s removed',
                 replace(v_job.mode, '_', ' '), v_job.file_name, v_upserted, v_removed),
          jsonb_build_object('mode', v_job.mode, 'upserted', v_upserted, 'removed', v_removed,
                             'invalid', v_job.invalid_rows, 'duplicates', v_job.duplicate_rows));
  return jsonb_build_object('upserted', v_upserted, 'removed', v_removed);
end $$;

-- -----------------------------------------------------------------------------
-- Admin dashboard statistics in a single round trip.
-- -----------------------------------------------------------------------------
create or replace function public.admin_dashboard_stats(p_pharmacy_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_ph public.pharmacies;
  v_cur public.inventory_snapshots;
  v_data public.inventory_snapshots;
  v_last_pub public.inventory_snapshots;
  v_interval integer;
begin
  perform private.require_role(p_pharmacy_id, array['owner', 'manager', 'staff']);
  select * into v_ph from public.pharmacies where id = p_pharmacy_id;
  select * into v_cur from public.inventory_snapshots where id = v_ph.current_snapshot_id;
  select * into v_data from public.inventory_snapshots where id = v_cur.data_snapshot_id;
  select * into v_last_pub from public.inventory_snapshots
    where pharmacy_id = p_pharmacy_id and kind = 'publication' order by published_at desc limit 1;
  select update_interval_days into v_interval from public.reminder_settings where pharmacy_id = p_pharmacy_id;

  return jsonb_build_object(
    'draft_total', (select count(*) from private.draft_rows(p_pharmacy_id)),
    'draft_in_stock', (select count(*) from private.draft_rows(p_pharmacy_id) where availability in ('in_stock', 'low_stock')),
    'draft_out_of_stock', (select count(*) from private.draft_rows(p_pharmacy_id) where availability = 'out_of_stock'),
    'draft_unknown', (select count(*) from private.draft_rows(p_pharmacy_id) where availability = 'unknown'),
    'published_total', coalesce(v_cur.record_count, 0),
    'published_in_stock', coalesce(v_cur.in_stock_count + v_cur.low_stock_count, 0),
    'published_out_of_stock', coalesce(v_cur.out_of_stock_count, 0),
    'last_confirmed_at', v_cur.published_at,
    'last_confirmation_kind', v_cur.kind,
    'last_data_published_at', v_data.published_at,
    'last_publication_at', v_last_pub.published_at,
    'has_unpublished_changes', v_ph.draft_revision <> v_ph.published_revision,
    'update_interval_days', coalesce(v_interval, 7),
    'archived_medicines', (select count(*) from public.medicines where pharmacy_id = p_pharmacy_id and archived_at is not null)
  );
end $$;

-- -----------------------------------------------------------------------------
-- Rate limiting. Keys are HMAC-SHA256 hex digests computed server-side with a
-- secret, so a caller cannot target another user's bucket.
-- -----------------------------------------------------------------------------
create or replace function public.rate_limit_hit(p_bucket text, p_key text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_max integer;
  v_window interval;
  v_row private.rate_limits;
  v_full text;
begin
  if p_key !~ '^[0-9a-f]{64}$' then raise exception 'invalid key' using errcode = '22023'; end if;
  case p_bucket
    when 'login' then v_max := 8; v_window := interval '15 minutes';
    when 'import' then v_max := 20; v_window := interval '1 hour';
    when 'export' then v_max := 30; v_window := interval '10 minutes';
    when 'upload' then v_max := 40; v_window := interval '1 hour';
    else raise exception 'unknown bucket' using errcode = '22023';
  end case;
  v_full := p_bucket || ':' || p_key;

  if random() < 0.02 then
    delete from private.rate_limits where window_start < now() - interval '1 day';
  end if;

  insert into private.rate_limits as rl (key, window_start, hits) values (v_full, now(), 1)
  on conflict (key) do update set
    hits = case when rl.window_start < now() - v_window then 1 else rl.hits + 1 end,
    window_start = case when rl.window_start < now() - v_window then now() else rl.window_start end
  returning * into v_row;
  return v_row.hits <= v_max;
end $$;

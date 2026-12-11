-- =============================================================================
-- Public read API. These views are the ONLY objects anon can read.
-- They run with the view owner's privileges (bypassing RLS) on purpose, and
-- therefore each one explicitly filters to published pharmacies and selects an
-- allow-listed set of columns. Optional inventory fields are masked in the
-- database according to pharmacy_settings.public_inventory_fields, so private
-- fields (e.g. purchase price for retail shops) never leave the database.
-- =============================================================================

create view public.public_pharmacy_profiles with (security_barrier = true) as
select
  p.id, p.slug, p.legal_name, p.display_name, p.pharmacy_type, p.institution_name,
  p.address_line1, p.address_line2, p.locality, p.city, p.district, p.state, p.pin_code,
  p.phone, p.alternate_phone, p.email, p.maps_url, p.website_url, p.logo_path,
  p.brand_primary, p.brand_secondary, p.business_hours, p.hours_note, p.default_language, p.is_demo,
  r.update_interval_days,
  s.public_inventory_fields, s.show_price_list, s.price_list_note, s.disclosure_note,
  cur.published_at  as stock_last_confirmed_at,
  cur.kind          as stock_last_confirmation_kind,
  dat.published_at  as stock_data_published_at,
  coalesce(cur.record_count, 0) as stock_record_count,
  p.updated_at      as profile_updated_at
from public.pharmacies p
join public.pharmacy_settings s on s.pharmacy_id = p.id
join public.reminder_settings r on r.pharmacy_id = p.id
left join public.inventory_snapshots cur on cur.id = p.current_snapshot_id
left join public.inventory_snapshots dat on dat.id = cur.data_snapshot_id
where p.is_published;

-- Hostname -> pharmacy routing table. Includes unpublished pharmacies so that the
-- owner can reach /admin on their own domain before the site goes live; the
-- public pages themselves check publication via public_pharmacy_profiles.
create view public.public_pharmacy_domains with (security_barrier = true) as
select d.hostname, d.is_primary, p.slug
from public.pharmacy_domains d
join public.pharmacies p on p.id = d.pharmacy_id;

create view public.public_documents with (security_barrier = true) as
select d.id, d.pharmacy_id, d.kind, d.title, d.mime_type, d.size_bytes, d.storage_path, d.updated_at
from public.uploaded_documents d
join public.pharmacies p on p.id = d.pharmacy_id
where p.is_published and d.is_public and d.is_redacted and d.publication_authorized_at is not null
  and d.archived_at is null;

create view public.public_licences with (security_barrier = true) as
select l.id, l.pharmacy_id, l.licence_number, l.licence_type, l.holder_name, l.issue_date, l.valid_until,
       l.retention_details, l.status, l.licensing_authority, l.display_order, l.updated_at,
       pd.id as document_id, pd.title as document_title
from public.pharmacy_licences l
join public.pharmacies p on p.id = l.pharmacy_id
left join public.public_documents pd on pd.id = l.document_id
where p.is_published and l.archived_at is null;

create view public.public_pharmacists with (security_barrier = true) as
select ph.id, ph.pharmacy_id, ph.full_name, ph.registration_number, ph.council_name, ph.qualification,
       ph.photo_path, ph.photo_taken_on, ph.is_primary, ph.display_order, ph.updated_at
from public.pharmacists ph
join public.pharmacies p on p.id = ph.pharmacy_id
where p.is_published and ph.archived_at is null;

create view public.public_inventory with (security_barrier = true) as
select
  pi.id,
  p.id as pharmacy_id,
  pi.medicine_name,
  case when 'generic_name'   = any (s.public_inventory_fields) then pi.generic_name end   as generic_name,
  case when 'brand_name'     = any (s.public_inventory_fields) then pi.brand_name end     as brand_name,
  case when 'manufacturer'   = any (s.public_inventory_fields) then pi.manufacturer end   as manufacturer,
  case when 'strength'       = any (s.public_inventory_fields) then pi.strength end       as strength,
  case when 'dosage_form'    = any (s.public_inventory_fields) then pi.dosage_form end    as dosage_form,
  case when 'pack_size'      = any (s.public_inventory_fields) then pi.pack_size end      as pack_size,
  case when 'batch_number'   = any (s.public_inventory_fields) then pi.batch_number end   as batch_number,
  case when 'expiry_date'    = any (s.public_inventory_fields) then pi.expiry_date end    as expiry_date,
  case when 'quantity'       = any (s.public_inventory_fields) then pi.quantity end       as quantity,
  case when 'quantity'       = any (s.public_inventory_fields) then pi.stock_unit end     as stock_unit,
  -- Expired stock is never presented as available, even if the list was published earlier.
  case when pi.expiry_date is not null and pi.expiry_date < (now() at time zone 'Asia/Kolkata')::date
       then 'expired' else pi.availability end as availability,
  case when 'mrp'            = any (s.public_inventory_fields) then pi.mrp_paise end            as mrp_paise,
  case when 'selling_price'  = any (s.public_inventory_fields) then pi.selling_price_paise end  as selling_price_paise,
  case when 'purchase_price' = any (s.public_inventory_fields) then pi.purchase_price_paise end as purchase_price_paise,
  case when 'ptr'            = any (s.public_inventory_fields) then pi.ptr_paise end            as ptr_paise,
  case when 'ptc'            = any (s.public_inventory_fields) then pi.ptc_paise end            as ptc_paise,
  pi.price_unit
from public.pharmacies p
join public.pharmacy_settings s on s.pharmacy_id = p.id
join public.inventory_snapshots cur on cur.id = p.current_snapshot_id
join public.published_inventory pi on pi.snapshot_id = cur.data_snapshot_id
where p.is_published;

create view public.public_inventory_manufacturers with (security_barrier = true) as
select pi.pharmacy_id, pi.manufacturer, count(*)::integer as item_count
from public.pharmacies p
join public.pharmacy_settings s on s.pharmacy_id = p.id and 'manufacturer' = any (s.public_inventory_fields)
join public.inventory_snapshots cur on cur.id = p.current_snapshot_id
join public.published_inventory pi on pi.snapshot_id = cur.data_snapshot_id
where p.is_published and pi.manufacturer is not null
group by pi.pharmacy_id, pi.manufacturer;

grant select on public.public_pharmacy_profiles, public.public_pharmacy_domains, public.public_documents,
  public.public_licences, public.public_pharmacists, public.public_inventory, public.public_inventory_manufacturers
  to anon, authenticated;

-- Search the live public stock list. Searching happens inside the database so
-- that the searchable text (which can include fields hidden from the public
-- view) is never itself returned.
create or replace function public.search_public_inventory(
  p_pharmacy_id uuid,
  p_query text default null,
  p_manufacturer text default null,
  p_availability text default null,
  p_limit integer default 25,
  p_offset integer default 0)
returns table (
  id uuid, medicine_name text, generic_name text, brand_name text, manufacturer text, strength text,
  dosage_form text, pack_size text, batch_number text, expiry_date date, quantity numeric, stock_unit text,
  availability text, mrp_paise bigint, selling_price_paise bigint, purchase_price_paise bigint,
  ptr_paise bigint, ptc_paise bigint, price_unit text, total_count bigint)
language sql stable security definer set search_path = '' as $$
  with params as (
    select nullif(btrim(left(p_query, 100)), '') as q,
           nullif(btrim(left(p_manufacturer, 200)), '') as mfr,
           nullif(p_availability, '') as av
  ), base as (
    select v.*, pi.search_text
    from public.public_inventory v
    join public.published_inventory pi on pi.id = v.id
    , params
    where v.pharmacy_id = p_pharmacy_id
      and (params.q is null or pi.search_text like '%' || private.norm(
             replace(replace(replace(params.q, '\', '\\'), '%', '\%'), '_', '\_')) || '%')
      and (params.mfr is null or v.manufacturer = params.mfr)
      and (params.av is null or v.availability = params.av
           or (params.av = 'available' and v.availability in ('in_stock', 'low_stock')))
  )
  select b.id, b.medicine_name, b.generic_name, b.brand_name, b.manufacturer, b.strength, b.dosage_form, b.pack_size,
         b.batch_number, b.expiry_date, b.quantity, b.stock_unit, b.availability, b.mrp_paise, b.selling_price_paise,
         b.purchase_price_paise, b.ptr_paise, b.ptc_paise, b.price_unit, count(*) over () as total_count
  from base b
  order by b.medicine_name, b.strength nulls first, b.batch_number nulls first, b.id
  limit least(greatest(coalesce(p_limit, 25), 1), 1000)
  offset greatest(coalesce(p_offset, 0), 0)
$$;
revoke all on function public.search_public_inventory(uuid, text, text, text, integer, integer) from public;
grant execute on function public.search_public_inventory(uuid, text, text, text, integer, integer) to anon, authenticated;

comment on view public.public_inventory is
  'Public stock list. Masked columns follow pharmacy_settings.public_inventory_fields.';

-- Public website redesign (Dec 2026)
--   1. pharmacies.hero_image_path      : optional per-pharmacy hero image (public-assets bucket)
--   2. pharmacy_settings.near_expiry_days: threshold for the public "near expiry" indicator
--   3. public_pharmacy_profiles          : exposes both (appended columns; existing columns unchanged)
--   4. search_public_inventory           : optional expiry-status filter (backward compatible:
--                                           the new parameter defaults to null)

alter table public.pharmacies
  add column hero_image_path text check (hero_image_path is null or length(hero_image_path) <= 300);

alter table public.pharmacy_settings
  add column near_expiry_days integer not null default 60 check (near_expiry_days between 0 and 365);

grant update (hero_image_path) on public.pharmacies to authenticated;
grant update (near_expiry_days) on public.pharmacy_settings to authenticated;

create or replace view public.public_pharmacy_profiles with (security_barrier = true) as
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
  p.updated_at      as profile_updated_at,
  p.hero_image_path,
  s.near_expiry_days
from public.pharmacies p
join public.pharmacy_settings s on s.pharmacy_id = p.id
join public.reminder_settings r on r.pharmacy_id = p.id
left join public.inventory_snapshots cur on cur.id = p.current_snapshot_id
left join public.inventory_snapshots dat on dat.id = cur.data_snapshot_id
where p.is_published;

drop function public.search_public_inventory(uuid, text, text, text, integer, integer);

-- p_expiry: 'expired' | 'near' | 'valid' | 'none' (null = no filter). It filters on the
-- *public* expiry value from public_inventory, so when a pharmacy hides expiry dates the
-- filter cannot be used to infer them (every row then counts as 'none').
create function public.search_public_inventory(
  p_pharmacy_id uuid,
  p_query text default null,
  p_manufacturer text default null,
  p_availability text default null,
  p_limit integer default 25,
  p_offset integer default 0,
  p_expiry text default null)
returns table (
  id uuid, medicine_name text, generic_name text, brand_name text, manufacturer text, strength text,
  dosage_form text, pack_size text, batch_number text, expiry_date date, quantity numeric, stock_unit text,
  availability text, mrp_paise bigint, selling_price_paise bigint, purchase_price_paise bigint,
  ptr_paise bigint, ptc_paise bigint, price_unit text, total_count bigint)
language sql stable security definer set search_path = '' as $$
  with params as (
    select nullif(btrim(left(p_query, 100)), '') as q,
           nullif(btrim(left(p_manufacturer, 200)), '') as mfr,
           nullif(p_availability, '') as av,
           nullif(p_expiry, '') as ex,
           (now() at time zone 'Asia/Kolkata')::date as today,
           coalesce((select s.near_expiry_days from public.pharmacy_settings s where s.pharmacy_id = p_pharmacy_id), 60) as near_days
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
      and (params.ex is null
           or (params.ex = 'none'    and v.expiry_date is null)
           or (params.ex = 'expired' and v.expiry_date < params.today)
           or (params.ex = 'near'    and v.expiry_date >= params.today and v.expiry_date <= params.today + params.near_days)
           or (params.ex = 'valid'   and v.expiry_date > params.today + params.near_days))
  )
  select b.id, b.medicine_name, b.generic_name, b.brand_name, b.manufacturer, b.strength, b.dosage_form, b.pack_size,
         b.batch_number, b.expiry_date, b.quantity, b.stock_unit, b.availability, b.mrp_paise, b.selling_price_paise,
         b.purchase_price_paise, b.ptr_paise, b.ptc_paise, b.price_unit, count(*) over () as total_count
  from base b
  order by b.medicine_name, b.strength nulls first, b.batch_number nulls first, b.id
  limit least(greatest(coalesce(p_limit, 25), 1), 1000)
  offset greatest(coalesce(p_offset, 0), 0)
$$;
revoke all on function public.search_public_inventory(uuid, text, text, text, integer, integer, text) from public;
grant execute on function public.search_public_inventory(uuid, text, text, text, integer, integer, text) to anon, authenticated;

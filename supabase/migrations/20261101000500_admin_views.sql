-- Convenience view for the admin inventory screen. security_invoker = true means
-- the caller's own privileges and RLS policies on the base tables apply.
create view public.admin_inventory with (security_invoker = true) as
select
  d.id, d.pharmacy_id, d.medicine_id,
  m.name, m.generic_name, m.brand_name, m.manufacturer, m.strength, m.dosage_form, m.pack_size,
  m.search_text, m.archived_at,
  d.batch_number, d.expiry_date, d.quantity, d.stock_unit, d.availability,
  d.mrp_paise, d.selling_price_paise, d.purchase_price_paise, d.ptr_paise, d.ptc_paise, d.price_unit,
  d.updated_at
from public.inventory_drafts d
join public.medicines m on m.id = d.medicine_id and m.pharmacy_id = d.pharmacy_id;

revoke all on public.admin_inventory from anon, public;
grant select on public.admin_inventory to authenticated, service_role;

-- =============================================================================
-- Storage buckets and policies.
--   public-assets : logos and pharmacist photographs (publicly readable).
--   documents     : licence documents and price lists (PRIVATE). A file is only
--                   downloadable by the public when its uploaded_documents row is
--                   marked public, redacted and authorised by the owner.
-- Object names must start with "<pharmacy_id>/".
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('public-assets', 'public-assets', true, 2097152, array['image/png', 'image/jpeg', 'image/webp']),
  ('documents', 'documents', false, 10485760, array['application/pdf', 'image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create or replace function private.object_pharmacy_id(p_name text)
returns uuid language plpgsql immutable set search_path = '' as $$
begin
  return split_part(p_name, '/', 1)::uuid;
exception when others then
  return null;
end $$;
grant execute on function private.object_pharmacy_id(text) to anon, authenticated;

-- public-assets: members (owner/manager) write inside their pharmacy folder.
create policy "public assets: members read" on storage.objects for select to authenticated
  using (bucket_id = 'public-assets'
         and private.object_pharmacy_id(name) in (select private.member_pharmacy_ids()));
create policy "public assets: managers insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'public-assets'
              and private.object_pharmacy_id(name) in (select private.member_pharmacy_ids(array['owner', 'manager'])));
create policy "public assets: managers update" on storage.objects for update to authenticated
  using (bucket_id = 'public-assets'
         and private.object_pharmacy_id(name) in (select private.member_pharmacy_ids(array['owner', 'manager'])));
create policy "public assets: managers delete" on storage.objects for delete to authenticated
  using (bucket_id = 'public-assets'
         and private.object_pharmacy_id(name) in (select private.member_pharmacy_ids(array['owner', 'manager'])));

-- documents: members read/write their own; the public may read only authorised documents.
create policy "documents: members read" on storage.objects for select to authenticated
  using (bucket_id = 'documents'
         and private.object_pharmacy_id(name) in (select private.member_pharmacy_ids()));
create policy "documents: public read of authorised files" on storage.objects for select to anon
  using (bucket_id = 'documents'
         and exists (select 1 from public.public_documents d where d.storage_path = name));
create policy "documents: managers insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'documents'
              and private.object_pharmacy_id(name) in (select private.member_pharmacy_ids(array['owner', 'manager'])));
create policy "documents: managers update" on storage.objects for update to authenticated
  using (bucket_id = 'documents'
         and private.object_pharmacy_id(name) in (select private.member_pharmacy_ids(array['owner', 'manager'])));

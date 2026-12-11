-- =============================================================================
-- UP Pharmacy Disclosure Template — core schema
-- All monetary amounts are stored as integer paise (bigint). Never floats.
-- All tables carry pharmacy_id for tenant isolation (except pharmacies itself).
-- =============================================================================

create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;

-- Internal helpers live in a schema that PostgREST does not expose.
create schema if not exists private;
revoke all on schema private from public;

-- -----------------------------------------------------------------------------
-- Pure helper functions (immutable, used in generated columns and hashing)
-- -----------------------------------------------------------------------------
create or replace function private.norm(t text)
returns text language sql immutable parallel safe set search_path = '' as $$
  select regexp_replace(lower(btrim(coalesce(t, ''))), '\s+', ' ', 'g')
$$;

create or replace function private.medicine_identity_key(
  p_name text, p_strength text, p_manufacturer text, p_pack_size text)
returns text language sql immutable parallel safe set search_path = '' as $$
  select private.norm(p_name) || '|' || private.norm(p_strength) || '|' ||
         private.norm(p_manufacturer) || '|' || private.norm(p_pack_size)
$$;

create or replace function private.batch_key(p_batch text)
returns text language sql immutable parallel safe set search_path = '' as $$
  select upper(regexp_replace(btrim(coalesce(p_batch, '')), '\s+', '', 'g'))
$$;

-- -----------------------------------------------------------------------------
-- pharmacies
-- -----------------------------------------------------------------------------
create table public.pharmacies (
  id                  uuid primary key default gen_random_uuid(),
  slug                text not null unique
                        check (slug ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$'),
  legal_name          text not null check (char_length(btrim(legal_name)) between 2 and 200),
  display_name        text check (char_length(display_name) <= 200),
  pharmacy_type       text not null default 'retail' check (pharmacy_type in ('retail', 'hospital')),
  institution_name    text check (char_length(institution_name) <= 200),
  address_line1       text not null check (char_length(btrim(address_line1)) between 3 and 300),
  address_line2       text check (char_length(address_line2) <= 300),
  locality            text check (char_length(locality) <= 120),
  city                text not null check (char_length(btrim(city)) between 2 and 120),
  district            text not null check (char_length(btrim(district)) between 2 and 120),
  state               text not null default 'Uttar Pradesh' check (char_length(btrim(state)) between 2 and 120),
  pin_code            text not null check (pin_code ~ '^[1-9][0-9]{5}$'),
  phone               text check (phone ~ '^[0-9+() -]{6,20}$'),
  alternate_phone     text check (alternate_phone ~ '^[0-9+() -]{6,20}$'),
  email               text check (email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' and char_length(email) <= 254),
  maps_url            text check (maps_url ~ '^https://' and char_length(maps_url) <= 1000),
  website_url         text check (website_url ~ '^https?://' and char_length(website_url) <= 300),
  logo_path           text check (char_length(logo_path) <= 500),
  brand_primary       text not null default '#0B5D3B' check (brand_primary ~ '^#[0-9a-fA-F]{6}$'),
  brand_secondary     text not null default '#DDF3E7' check (brand_secondary ~ '^#[0-9a-fA-F]{6}$'),
  business_hours      jsonb not null default '[]'::jsonb check (jsonb_typeof(business_hours) = 'array'),
  hours_note          text check (char_length(hours_note) <= 300),
  default_language    text not null default 'en' check (default_language in ('en', 'hi')),
  is_demo             boolean not null default false,
  is_published        boolean not null default false,
  -- Publication state (changed only by security-definer functions)
  current_snapshot_id uuid,
  draft_revision      bigint not null default 0,
  published_revision  bigint not null default -1,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
comment on table public.pharmacies is 'One row per licensed pharmacy (tenant).';
comment on column public.pharmacies.draft_revision is 'Incremented whenever draft inventory changes.';
comment on column public.pharmacies.published_revision is 'draft_revision at the time of the last publication/reset; differs => unpublished changes.';

create table public.pharmacy_domains (
  id          uuid primary key default gen_random_uuid(),
  pharmacy_id uuid not null references public.pharmacies (id) on delete cascade,
  hostname    text not null unique check (hostname ~ '^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?(:[0-9]{2,5})?$'),
  is_primary  boolean not null default false,
  created_at  timestamptz not null default now()
);
create index pharmacy_domains_pharmacy_idx on public.pharmacy_domains (pharmacy_id);
create unique index pharmacy_domains_one_primary on public.pharmacy_domains (pharmacy_id) where is_primary;

-- -----------------------------------------------------------------------------
-- pharmacy_users (membership + role)
-- -----------------------------------------------------------------------------
create table public.pharmacy_users (
  id           uuid primary key default gen_random_uuid(),
  pharmacy_id  uuid not null references public.pharmacies (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  role         text not null check (role in ('owner', 'manager', 'staff')),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 120),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (pharmacy_id, user_id)
);
create index pharmacy_users_user_idx on public.pharmacy_users (user_id);

-- -----------------------------------------------------------------------------
-- pharmacy_settings (disclosure configuration)
-- -----------------------------------------------------------------------------
create table public.pharmacy_settings (
  id                     uuid primary key default gen_random_uuid(),
  pharmacy_id            uuid not null unique references public.pharmacies (id) on delete cascade,
  public_inventory_fields text[] not null default
    array['generic_name','brand_name','manufacturer','strength','dosage_form','pack_size','mrp']::text[]
    check (public_inventory_fields <@ array['generic_name','brand_name','manufacturer','strength',
      'dosage_form','pack_size','batch_number','expiry_date','quantity','mrp','selling_price',
      'purchase_price','ptr','ptc']::text[]),
  low_stock_threshold    integer not null default 10 check (low_stock_threshold between 0 and 100000),
  show_price_list        boolean not null default false,
  price_list_note        text check (char_length(price_list_note) <= 1000),
  disclosure_note        text check (char_length(disclosure_note) <= 2000),
  import_column_mapping  jsonb not null default '{}'::jsonb check (jsonb_typeof(import_column_mapping) = 'object'),
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

create table public.reminder_settings (
  id                    uuid primary key default gen_random_uuid(),
  pharmacy_id           uuid not null unique references public.pharmacies (id) on delete cascade,
  enabled               boolean not null default true,
  update_interval_days  integer not null default 7 check (update_interval_days between 1 and 31),
  reminder_weekday      smallint not null default 1 check (reminder_weekday between 0 and 6),
  notify_emails         text[] not null default '{}'::text[] check (cardinality(notify_emails) <= 5),
  last_reminder_sent_at timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- uploaded_documents (logos, photos, licence documents, price lists)
-- -----------------------------------------------------------------------------
create table public.uploaded_documents (
  id                        uuid primary key default gen_random_uuid(),
  pharmacy_id               uuid not null references public.pharmacies (id) on delete cascade,
  kind                      text not null check (kind in ('licence', 'price_list', 'other')),
  title                     text not null check (char_length(btrim(title)) between 2 and 200),
  bucket                    text not null default 'documents' check (bucket = 'documents'),
  storage_path              text not null unique check (char_length(storage_path) <= 500),
  original_name             text check (char_length(original_name) <= 255),
  mime_type                 text not null check (mime_type in ('application/pdf', 'image/png', 'image/jpeg', 'image/webp')),
  size_bytes                integer not null check (size_bytes between 1 and 10485760),
  is_redacted               boolean not null default false,
  is_public                 boolean not null default false,
  publication_authorized_by uuid references auth.users (id) on delete set null,
  publication_authorized_at timestamptz,
  archived_at               timestamptz,
  created_by                uuid references auth.users (id) on delete set null,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  unique (id, pharmacy_id),
  -- A document can only be public if the owner confirmed redaction and authorised publication.
  constraint public_requires_authorisation check (
    not is_public or (is_redacted and publication_authorized_at is not null)
  )
);
create index uploaded_documents_pharmacy_idx on public.uploaded_documents (pharmacy_id, kind);

-- -----------------------------------------------------------------------------
-- pharmacy_licences
-- -----------------------------------------------------------------------------
create table public.pharmacy_licences (
  id                  uuid primary key default gen_random_uuid(),
  pharmacy_id         uuid not null references public.pharmacies (id) on delete cascade,
  licence_number      text not null check (char_length(btrim(licence_number)) between 2 and 100),
  licence_type        text check (char_length(licence_type) <= 120),
  holder_name         text not null check (char_length(btrim(holder_name)) between 2 and 200),
  issue_date          date,
  valid_until         date,
  retention_details   text check (char_length(retention_details) <= 500),
  status              text not null default 'active'
                        check (status in ('active', 'renewal_applied', 'expired', 'suspended', 'cancelled', 'superseded')),
  licensing_authority text check (char_length(licensing_authority) <= 200),
  document_id         uuid,
  display_order       integer not null default 0,
  archived_at         timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint licence_dates check (valid_until is null or issue_date is null or valid_until >= issue_date),
  constraint licence_document_fk foreign key (document_id, pharmacy_id)
    references public.uploaded_documents (id, pharmacy_id) on delete set null (document_id)
);
create index pharmacy_licences_pharmacy_idx on public.pharmacy_licences (pharmacy_id) where archived_at is null;

-- -----------------------------------------------------------------------------
-- pharmacists
-- -----------------------------------------------------------------------------
create table public.pharmacists (
  id                  uuid primary key default gen_random_uuid(),
  pharmacy_id         uuid not null references public.pharmacies (id) on delete cascade,
  full_name           text not null check (char_length(btrim(full_name)) between 2 and 200),
  registration_number text not null check (char_length(btrim(registration_number)) between 2 and 100),
  council_name        text check (char_length(council_name) <= 200),
  qualification       text check (char_length(qualification) <= 200),
  photo_path          text check (char_length(photo_path) <= 500),
  photo_taken_on      date,
  is_primary          boolean not null default false,
  appointed_on        date,
  display_order       integer not null default 0,
  archived_at         timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index pharmacists_pharmacy_idx on public.pharmacists (pharmacy_id) where archived_at is null;

-- -----------------------------------------------------------------------------
-- medicines (product identity) and inventory_drafts (stock lines, private)
-- -----------------------------------------------------------------------------
create table public.medicines (
  id           uuid primary key default gen_random_uuid(),
  pharmacy_id  uuid not null references public.pharmacies (id) on delete cascade,
  name         text not null check (char_length(btrim(name)) between 1 and 200),
  generic_name text check (char_length(generic_name) <= 300),
  brand_name   text check (char_length(brand_name) <= 200),
  manufacturer text check (char_length(manufacturer) <= 200),
  strength     text check (char_length(strength) <= 100),
  dosage_form  text check (char_length(dosage_form) <= 60),
  pack_size    text check (char_length(pack_size) <= 60),
  identity_key text generated always as (private.medicine_identity_key(name, strength, manufacturer, pack_size)) stored,
  search_text  text generated always as (
                 private.norm(name) || ' ' || private.norm(generic_name) || ' ' ||
                 private.norm(brand_name) || ' ' || private.norm(manufacturer)) stored,
  archived_at  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (id, pharmacy_id),
  unique (pharmacy_id, identity_key)
);
create index medicines_search_trgm on public.medicines using gin (search_text extensions.gin_trgm_ops);
create index medicines_pharmacy_name_idx on public.medicines (pharmacy_id, name);

create table public.inventory_drafts (
  id                   uuid primary key default gen_random_uuid(),
  pharmacy_id          uuid not null references public.pharmacies (id) on delete cascade,
  medicine_id          uuid not null,
  batch_number         text check (char_length(batch_number) <= 60),
  batch_key            text generated always as (private.batch_key(batch_number)) stored,
  expiry_date          date,
  quantity             numeric(14, 3) check (quantity >= 0 and quantity <= 100000000),
  stock_unit           text check (char_length(stock_unit) <= 40),
  availability         text not null default 'auto'
                         check (availability in ('auto', 'in_stock', 'low_stock', 'out_of_stock')),
  mrp_paise            bigint check (mrp_paise between 0 and 100000000000),
  selling_price_paise  bigint check (selling_price_paise between 0 and 100000000000),
  purchase_price_paise bigint check (purchase_price_paise between 0 and 100000000000),
  ptr_paise            bigint check (ptr_paise between 0 and 100000000000),
  ptc_paise            bigint check (ptc_paise between 0 and 100000000000),
  price_unit           text check (char_length(price_unit) <= 60),
  last_import_job_id   uuid,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  updated_by           uuid references auth.users (id) on delete set null,
  constraint inventory_drafts_medicine_fk foreign key (medicine_id, pharmacy_id)
    references public.medicines (id, pharmacy_id) on delete cascade,
  constraint inventory_drafts_unique_batch unique (medicine_id, batch_key)
);
create index inventory_drafts_pharmacy_idx on public.inventory_drafts (pharmacy_id);
create index inventory_drafts_medicine_idx on public.inventory_drafts (medicine_id);

-- -----------------------------------------------------------------------------
-- inventory_snapshots (immutable publication records) and published_inventory
-- -----------------------------------------------------------------------------
create table public.inventory_snapshots (
  id                   uuid primary key default gen_random_uuid(),
  pharmacy_id          uuid not null references public.pharmacies (id) on delete cascade,
  kind                 text not null check (kind in ('publication', 'reconfirmation', 'restore')),
  data_snapshot_id     uuid not null,
  previous_snapshot_id uuid,
  published_by         uuid references auth.users (id) on delete set null,
  published_by_name    text,
  published_at         timestamptz not null default now(),
  record_count         integer not null default 0 check (record_count >= 0),
  in_stock_count       integer not null default 0,
  low_stock_count      integer not null default 0,
  out_of_stock_count   integer not null default 0,
  unknown_count        integer not null default 0,
  added_count          integer not null default 0,
  removed_count        integer not null default 0,
  changed_count        integer not null default 0,
  draft_revision       bigint not null,
  confirmation_text    text not null check (char_length(btrim(confirmation_text)) between 10 and 1000),
  notes                text check (char_length(notes) <= 1000),
  unique (id, pharmacy_id),
  constraint snapshot_data_fk foreign key (data_snapshot_id, pharmacy_id)
    references public.inventory_snapshots (id, pharmacy_id),
  constraint snapshot_prev_fk foreign key (previous_snapshot_id, pharmacy_id)
    references public.inventory_snapshots (id, pharmacy_id)
);
create index inventory_snapshots_pharmacy_idx on public.inventory_snapshots (pharmacy_id, published_at desc);

alter table public.pharmacies
  add constraint pharmacies_current_snapshot_fk foreign key (current_snapshot_id)
  references public.inventory_snapshots (id) on delete set null;

create table public.published_inventory (
  id                   uuid primary key default gen_random_uuid(),
  snapshot_id          uuid not null,
  pharmacy_id          uuid not null,
  draft_id             uuid not null,
  medicine_id          uuid,
  medicine_name        text not null,
  generic_name         text,
  brand_name           text,
  manufacturer         text,
  strength             text,
  dosage_form          text,
  pack_size            text,
  batch_number         text,
  expiry_date          date,
  quantity             numeric(14, 3),
  stock_unit           text,
  availability         text not null check (availability in ('in_stock', 'low_stock', 'out_of_stock', 'unknown')),
  mrp_paise            bigint,
  selling_price_paise  bigint,
  purchase_price_paise bigint,
  ptr_paise            bigint,
  ptc_paise            bigint,
  price_unit           text,
  source_updated_at    timestamptz not null,
  row_hash             text not null,
  search_text          text not null,
  constraint published_inventory_snapshot_fk foreign key (snapshot_id, pharmacy_id)
    references public.inventory_snapshots (id, pharmacy_id) on delete cascade
);
create index published_inventory_snapshot_name_idx on public.published_inventory (snapshot_id, medicine_name, id);
create index published_inventory_snapshot_draft_idx on public.published_inventory (snapshot_id, draft_id);
create index published_inventory_snapshot_mfr_idx on public.published_inventory (snapshot_id, manufacturer);
create index published_inventory_search_trgm on public.published_inventory using gin (search_text extensions.gin_trgm_ops);
create index published_inventory_pharmacy_idx on public.published_inventory (pharmacy_id);

-- -----------------------------------------------------------------------------
-- price_records (private price change history)
-- -----------------------------------------------------------------------------
create table public.price_records (
  id                   uuid primary key default gen_random_uuid(),
  pharmacy_id          uuid not null references public.pharmacies (id) on delete cascade,
  draft_id             uuid,
  medicine_id          uuid,
  batch_number         text,
  mrp_paise            bigint,
  selling_price_paise  bigint,
  purchase_price_paise bigint,
  ptr_paise            bigint,
  ptc_paise            bigint,
  price_unit           text,
  source               text not null default 'manual' check (source in ('manual', 'import', 'system')),
  recorded_by          uuid references auth.users (id) on delete set null,
  recorded_at          timestamptz not null default now()
);
create index price_records_pharmacy_idx on public.price_records (pharmacy_id, recorded_at desc);
create index price_records_draft_idx on public.price_records (draft_id);

-- -----------------------------------------------------------------------------
-- import_jobs and staged rows
-- -----------------------------------------------------------------------------
create table public.import_jobs (
  id              uuid primary key default gen_random_uuid(),
  pharmacy_id     uuid not null references public.pharmacies (id) on delete cascade,
  created_by      uuid references auth.users (id) on delete set null,
  file_name       text not null check (char_length(file_name) <= 255),
  file_type       text not null check (file_type in ('csv', 'xlsx')),
  file_size       integer not null check (file_size between 1 and 10485760),
  status          text not null default 'uploaded'
                    check (status in ('uploaded', 'validated', 'applied', 'cancelled', 'failed')),
  mode            text not null default 'partial_update' check (mode in ('full_replace', 'partial_update')),
  headers         text[] not null default '{}'::text[],
  column_mapping  jsonb not null default '{}'::jsonb check (jsonb_typeof(column_mapping) = 'object'),
  total_rows      integer not null default 0,
  valid_rows      integer not null default 0,
  invalid_rows    integer not null default 0,
  duplicate_rows  integer not null default 0,
  insert_count    integer not null default 0,
  update_count    integer not null default 0,
  unchanged_count integer not null default 0,
  remove_count    integer not null default 0,
  error_message   text check (char_length(error_message) <= 2000),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  applied_at      timestamptz,
  cancelled_at    timestamptz,
  unique (id, pharmacy_id)
);
create index import_jobs_pharmacy_idx on public.import_jobs (pharmacy_id, created_at desc);

alter table public.inventory_drafts
  add constraint inventory_drafts_import_fk foreign key (last_import_job_id)
  references public.import_jobs (id) on delete set null;

create table public.import_job_rows (
  id          uuid primary key default gen_random_uuid(),
  job_id      uuid not null,
  pharmacy_id uuid not null,
  row_number  integer not null check (row_number >= 1),
  raw         jsonb not null check (jsonb_typeof(raw) = 'array'),
  data        jsonb,
  status      text not null default 'pending' check (status in ('pending', 'valid', 'invalid', 'duplicate')),
  errors      text[] not null default '{}'::text[],
  action      text check (action in ('insert', 'update', 'unchanged')),
  constraint import_job_rows_job_fk foreign key (job_id, pharmacy_id)
    references public.import_jobs (id, pharmacy_id) on delete cascade,
  unique (job_id, row_number)
);
create index import_job_rows_job_status_idx on public.import_job_rows (job_id, status);

-- -----------------------------------------------------------------------------
-- audit_logs (append-only)
-- -----------------------------------------------------------------------------
create table public.audit_logs (
  id          uuid primary key default gen_random_uuid(),
  pharmacy_id uuid references public.pharmacies (id) on delete cascade,
  actor_id    uuid,
  actor_role  text,
  action      text not null,
  entity_type text not null,
  entity_id   uuid,
  summary     text,
  old_data    jsonb,
  new_data    jsonb,
  created_at  timestamptz not null default now()
);
create index audit_logs_pharmacy_idx on public.audit_logs (pharmacy_id, created_at desc);

-- -----------------------------------------------------------------------------
-- rate_limits (keys are server-side HMACs; never raw IPs or emails)
-- -----------------------------------------------------------------------------
create table private.rate_limits (
  key          text primary key,
  window_start timestamptz not null,
  hits         integer not null
);

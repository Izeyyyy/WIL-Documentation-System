-- WIL Document Management System: tables, enums and indexes.
-- See docs/decisions.md for every difference from the SDD.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- enums

create type public.user_role as enum ('admin', 'staff', 'viewer');
create type public.sync_trigger as enum ('initial', 'scheduled', 'manual');
create type public.reg_status as enum ('unclassified', 'registered', 'excluded', 'removed');
create type public.code_status as enum ('provisional', 'confirmed');
create type public.record_status as enum ('complete', 'incomplete');
create type public.match_target as enum ('filename', 'folder_path', 'ocr_text');
create type public.field_source as enum ('user_input', 'document', 'system');
create type public.drive_mode as enum ('shared_drive', 'folder');

-- ---------------------------------------------------------------- people

-- One row per allowed person. id = auth.users.id (the Administrator pre-creates the auth user).
create table public.profiles (
  id uuid primary key references auth.users (id),
  email text not null,
  full_name text,
  role public.user_role not null default 'viewer',
  is_active boolean not null default true,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_email_lower check (email = lower(email))
);
create unique index profiles_email_key on public.profiles (email);

-- ---------------------------------------------------------------- reference codes

create table public.categories (
  code text primary key check (code ~ '^[A-Z]{3}$'),
  name text not null check (btrim(name) <> ''),
  description text,
  is_active boolean not null default true
);

create table public.purposes (
  code text primary key check (code ~ '^[ABC][0-9]$'),
  name text not null check (btrim(name) <> ''),
  group_name text not null check (group_name in ('Internal', 'University', 'External')),
  description text,
  is_active boolean not null default true
);

-- Fields a document of this category must have to count as complete.
create table public.required_field_rules (
  id bigint generated always as identity primary key,
  category_code text not null references public.categories (code) on update cascade,
  field_name text not null check (field_name in ('title', 'description', 'document_date')),
  is_required boolean not null default true,
  unique (category_code, field_name)
);

create table public.classification_rules (
  id bigint generated always as identity primary key,
  pattern text not null check (btrim(pattern) <> '' and ('' ~* pattern) is not null), -- must be a valid regex
  match_on public.match_target not null,
  category_code text not null references public.categories (code) on update cascade,
  purpose_code text not null references public.purposes (code) on update cascade,
  priority integer not null default 100,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index classification_rules_active_idx on public.classification_rules (priority, id) where is_active;

-- Per category + purpose + year. Never decremented, so retired codes are never reissued.
create table public.sequence_counters (
  category_code text not null references public.categories (code) on update cascade,
  purpose_code text not null references public.purposes (code) on update cascade,
  doc_year integer not null check (doc_year between 1900 and 9999),
  last_value integer not null check (last_value between 0 and 999),
  primary key (category_code, purpose_code, doc_year)
);

-- ---------------------------------------------------------------- Drive

-- Single row (id = 1). The refresh token lives in Vault; only its secret id is stored here.
create table public.drive_config (
  id smallint primary key default 1 check (id = 1),
  drive_mode public.drive_mode,
  root_id text,
  root_name text,
  google_account_email text,
  refresh_token_secret_id uuid,
  status text not null default 'not_connected'
    check (status in ('not_connected', 'authorized', 'connected', 'needs_reconnect')),
  status_message text,
  poll_interval_minutes integer not null default 15 check (poll_interval_minutes between 5 and 1440),
  excluded_folder_ids text[] not null default '{}',
  start_page_token text,
  last_synced_at timestamptz,
  configured_by uuid references public.profiles (id),
  updated_at timestamptz not null default now()
);

create table public.sync_runs (
  id bigint generated always as identity primary key,
  trigger public.sync_trigger not null,
  triggered_by uuid references public.profiles (id),
  status text not null default 'running' check (status in ('running', 'succeeded', 'failed')),
  full_rescan boolean not null default false,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  files_added integer not null default 0,
  files_updated integer not null default 0,
  files_removed integer not null default 0,
  warning text,
  error_message text
);
-- Only one run may be in progress at a time.
create unique index sync_runs_one_running on public.sync_runs ((true)) where status = 'running';
create index sync_runs_started_idx on public.sync_runs (started_at desc);

-- Folders under the configured root, so paths and exclusions can be resolved without Drive calls.
create table public.drive_folders (
  folder_id text primary key,
  name text not null,
  parent_id text,
  folder_path text not null,
  is_excluded boolean not null default false,
  is_removed boolean not null default false
);

create table public.drive_files (
  drive_file_id text primary key,
  name text not null,
  mime_type text,
  size_bytes bigint,
  web_view_link text,
  parent_id text,
  folder_path text,
  created_time timestamptz,
  modified_time timestamptz,
  is_trashed boolean not null default false,
  registration_status public.reg_status not null default 'unclassified',
  -- false while the document code still has to be written to the file's appProperties.
  app_properties_synced boolean not null default true,
  first_seen_at timestamptz not null default now(),
  last_sync_id bigint references public.sync_runs (id),
  removed_at timestamptz
);
create index drive_files_status_idx on public.drive_files (registration_status);
create index drive_files_pending_props_idx on public.drive_files (drive_file_id) where not app_properties_synced;

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  drive_file_id text not null unique references public.drive_files (drive_file_id),
  document_code text not null unique,
  office_code text not null default 'WIL',
  category_code text not null references public.categories (code) on update cascade,
  purpose_code text not null references public.purposes (code) on update cascade,
  doc_year integer not null,
  sequence_no integer not null check (sequence_no between 1 and 999),
  code_status public.code_status not null default 'provisional',
  title text,
  description text,
  document_date date,
  record_status public.record_status not null default 'incomplete',
  missing_fields text[] not null default '{}',
  registered_at timestamptz not null default now(),
  registered_by uuid references public.profiles (id),
  confirmed_at timestamptz,
  confirmed_by uuid references public.profiles (id),
  updated_at timestamptz not null default now(),
  search_vector tsvector generated always as (
    setweight(to_tsvector('simple'::regconfig, coalesce(title, '')), 'A')
    || setweight(to_tsvector('simple'::regconfig, coalesce(description, '')), 'B')
  ) stored
);
create index documents_code_prefix_idx on public.documents (document_code text_pattern_ops);
create index documents_search_idx on public.documents using gin (search_vector);
create index documents_category_idx on public.documents (category_code, purpose_code);
create index documents_registered_idx on public.documents (registered_at desc, id);
create index documents_doc_date_idx on public.documents (document_date);
create index documents_incomplete_idx on public.documents (category_code) where record_status = 'incomplete';

-- UC-2.5 (OCR) is out of scope for this release; the table is kept for it.
create table public.ocr_results (
  id uuid primary key default gen_random_uuid(),
  drive_file_id text not null references public.drive_files (drive_file_id),
  extracted_text text,
  language text default 'en',
  status text,
  requested_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- reports

create table public.report_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  report_type text not null
    check (report_type in ('event_accomplishment', 'terminal_report', 'program_summary')),
  google_doc_id text not null unique,
  output_folder_id text not null,
  category_code text not null references public.categories (code) on update cascade,
  purpose_code text references public.purposes (code) on update cascade, -- null: chosen when generating
  is_active boolean not null default true,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.template_fields (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.report_templates (id) on delete cascade,
  placeholder text not null check (placeholder ~ '^[A-Za-z0-9_.]+$'),
  label text not null check (btrim(label) <> ''),
  source public.field_source not null default 'user_input',
  -- For source 'document': the documents column to copy; for 'system': the system value.
  source_key text,
  data_type text not null default 'text' check (data_type in ('text', 'date', 'number')),
  is_required boolean not null default true,
  sort_order integer not null default 0,
  unique (template_id, placeholder),
  check (
    (source = 'user_input' and source_key is null)
    or (source = 'document' and source_key in ('document_code', 'title', 'description', 'document_date', 'category_code', 'purpose_code'))
    or (source = 'system' and source_key in ('today', 'prepared_by', 'report_code'))
  )
);

create table public.generated_reports (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.report_templates (id),
  status text not null default 'draft' check (status in ('draft', 'generated', 'failed')),
  title text,
  purpose_code text references public.purposes (code) on update cascade,
  input_values jsonb not null default '{}',
  related_document_ids uuid[] not null default '{}',
  output_drive_file_id text,
  document_id uuid references public.documents (id),
  error_message text,
  duration_ms integer,
  generated_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  generated_at timestamptz
);
create index generated_reports_generated_idx on public.generated_reports (generated_at desc) where status = 'generated';

-- ---------------------------------------------------------------- audit

-- Append-only (see the guard trigger in the functions migration). actor_id has no FK on purpose:
-- an FK action would need to UPDATE or DELETE audit rows.
create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  entity_type text,
  entity_id text,
  old_values jsonb,
  new_values jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc, id desc);
create index audit_logs_actor_idx on public.audit_logs (actor_id, created_at desc);
create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id, created_at desc);

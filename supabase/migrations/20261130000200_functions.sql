-- Helpers, integrity triggers and the RPCs the app and the sync job call.
-- Security-definer functions pin search_path to '' and qualify every name.

-- ---------------------------------------------------------------- caller helpers

-- Role of the signed-in user, or null when there is no active profile.
create function public.app_role() returns public.user_role
language sql stable security definer set search_path = '' as $$
  select p.role from public.profiles p where p.id = auth.uid() and p.is_active
$$;

create function public.is_admin() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(public.app_role() = 'admin', false)
$$;

create function public.is_staff_or_admin() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(public.app_role() in ('admin', 'staff'), false)
$$;

-- Service-role API calls, and direct database sessions (pg_cron, migrations) that carry no JWT.
create function public.is_system() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'role', '') = 'service_role'
      or nullif(current_setting('request.jwt.claims', true), '') is null
$$;

create function public.require_staff() returns void
language plpgsql stable set search_path = '' as $$
begin
  if not (public.is_staff_or_admin() or public.is_system()) then
    raise exception 'Only Records Staff and Administrators can do this.' using errcode = '42501';
  end if;
end $$;

-- ---------------------------------------------------------------- generic triggers

create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Writes one audit row per changed row. TG_ARGV[0] names the key column.
-- Updates store only the changed columns; updates that only touch bookkeeping columns are skipped.
create function public.audit_row_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  old_j jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) - 'search_vector' - 'updated_at' end;
  new_j jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) - 'search_vector' - 'updated_at' end;
  noise text[] := array['last_login_at', 'start_page_token', 'last_synced_at', 'missing_fields', 'record_status'];
  changed text[];
  key text;
begin
  if tg_op = 'UPDATE' then
    select coalesce(array_agg(n.key), '{}') into changed
    from jsonb_each(new_j) n
    where n.value is distinct from old_j -> n.key;

    if changed <@ noise then
      return null;
    end if;

    for key in select jsonb_object_keys(new_j) loop
      if not key = any (changed) then
        old_j := old_j - key;
        new_j := new_j - key;
      end if;
    end loop;
  end if;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values)
  values (
    auth.uid(),
    tg_op,
    tg_table_name,
    coalesce(to_jsonb(new), to_jsonb(old)) ->> tg_argv[0],
    old_j,
    new_j
  );
  return null;
end $$;

-- ---------------------------------------------------------------- audit log is append-only

create function public.audit_logs_block_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'audit_logs is append-only.' using errcode = '42501';
end $$;

create trigger audit_logs_no_update_delete before update or delete on public.audit_logs
  for each row execute function public.audit_logs_block_change();
create trigger audit_logs_no_truncate before truncate on public.audit_logs
  for each statement execute function public.audit_logs_block_change();

-- ---------------------------------------------------------------- profiles

-- The last active Administrator can never be deactivated, demoted or deleted.
create function public.guard_last_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'admin' and old.is_active
     and (tg_op = 'DELETE' or new.role <> 'admin' or not new.is_active) then
    -- Lock every active admin row so two concurrent demotions cannot both pass.
    perform 1 from public.profiles where role = 'admin' and is_active for update;
    if not exists (
      select 1 from public.profiles where role = 'admin' and is_active and id <> old.id
    ) then
      raise exception 'The last active Administrator cannot be deactivated or demoted.'
        using errcode = '23514';
    end if;
  end if;
  return coalesce(new, old);
end $$;

create trigger profiles_guard_last_admin before update or delete on public.profiles
  for each row execute function public.guard_last_admin();
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------- reference codes

-- A rule may not point at an inactive category or purpose.
create function public.check_rule_codes_active() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.is_active and (
    not exists (select 1 from public.categories where code = new.category_code and is_active)
    or not exists (select 1 from public.purposes where code = new.purpose_code and is_active)
  ) then
    raise exception 'A rule cannot use an inactive category or purpose.' using errcode = '23514';
  end if;
  return new;
end $$;

create trigger classification_rules_active_codes before insert or update on public.classification_rules
  for each row execute function public.check_rule_codes_active();

-- Deactivating a code also deactivates the rules that use it.
create function public.deactivate_rules_for_code() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.is_active and not new.is_active then
    update public.classification_rules set is_active = false
    where is_active and (category_code = new.code or purpose_code = new.code);
  end if;
  return null;
end $$;

create trigger categories_deactivate_rules after update on public.categories
  for each row execute function public.deactivate_rules_for_code();
create trigger purposes_deactivate_rules after update on public.purposes
  for each row execute function public.deactivate_rules_for_code();

-- Codes are never deleted (only deactivated); renaming a code would change issued document codes.
create function public.block_code_delete() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Reference codes cannot be deleted. Deactivate the code instead.' using errcode = '42501';
  end if;
  if new.code <> old.code then
    raise exception 'A reference code cannot be renamed.' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger categories_no_delete before update or delete on public.categories
  for each row execute function public.block_code_delete();
create trigger purposes_no_delete before update or delete on public.purposes
  for each row execute function public.block_code_delete();

-- ---------------------------------------------------------------- document codes

-- Next code for category + purpose + year. One atomic upsert; the row lock serialises callers.
create function public.generate_document_code(
  p_category text, p_purpose text, p_year integer, p_office text default 'WIL'
) returns table (code text, seq integer)
language plpgsql security definer set search_path = '' as $$
declare
  v_seq integer;
begin
  perform public.require_staff();

  if not exists (select 1 from public.categories c where c.code = p_category and c.is_active) then
    raise exception 'Category % is missing or inactive.', p_category using errcode = '22023';
  end if;
  if not exists (select 1 from public.purposes p where p.code = p_purpose and p.is_active) then
    raise exception 'Purpose % is missing or inactive.', p_purpose using errcode = '22023';
  end if;

  insert into public.sequence_counters as sc (category_code, purpose_code, doc_year, last_value)
  values (p_category, p_purpose, p_year, 1)
  on conflict (category_code, purpose_code, doc_year)
    do update set last_value = sc.last_value + 1
  returning sc.last_value into v_seq;
  -- last_value has a CHECK (<= 999), so the 1000th code fails before it is returned.

  return query select format('%s-%s-%s-%s-%s', p_office, p_category, p_purpose, p_year, lpad(v_seq::text, 3, '0')), v_seq;
exception
  when check_violation then
    raise exception 'No codes left for %-%-%: the sequence is capped at 999.', p_category, p_purpose, p_year
      using errcode = '23514';
end $$;

-- ---------------------------------------------------------------- documents integrity

-- Recomputes missing_fields and record_status from required_field_rules.
create function public.compute_completeness() returns trigger
language plpgsql set search_path = '' as $$
begin
  select coalesce(array_agg(r.field_name order by r.field_name), '{}')
  into new.missing_fields
  from public.required_field_rules r
  where r.category_code = new.category_code
    and r.is_required
    and case r.field_name
      when 'title' then nullif(btrim(new.title), '') is null
      when 'description' then nullif(btrim(new.description), '') is null
      when 'document_date' then new.document_date is null
    end;

  new.record_status := case when cardinality(new.missing_fields) = 0 then 'complete' else 'incomplete' end;
  return new;
end $$;

-- Code columns change only inside the code RPCs (which set app.code_change), and a confirmed
-- code never changes. A provisional document's category/purpose changes only through correction.
create function public.guard_document_code() returns trigger
language plpgsql set search_path = '' as $$
declare
  in_rpc boolean := coalesce(current_setting('app.code_change', true), '') = 'on';
begin
  if (new.document_code, new.sequence_no, new.doc_year, new.office_code, new.drive_file_id, new.registered_at)
     is distinct from
     (old.document_code, old.sequence_no, old.doc_year, old.office_code, old.drive_file_id, old.registered_at)
  then
    if old.code_status = 'confirmed' then
      raise exception 'A confirmed document code never changes.' using errcode = '42501';
    end if;
    if not in_rpc then
      raise exception 'Use the Correct action to change a provisional code.' using errcode = '42501';
    end if;
  end if;

  if new.code_status is distinct from old.code_status and not in_rpc then
    raise exception 'Use the Confirm action to confirm a code.' using errcode = '42501';
  end if;

  if old.code_status = 'provisional' and not in_rpc
     and (new.category_code, new.purpose_code) is distinct from (old.category_code, old.purpose_code) then
    raise exception 'This document has a provisional code. Correct its category or purpose on the Review New Documents screen.'
      using errcode = '42501';
  end if;
  return new;
end $$;

-- updated_at moves only on real edits, so the optimistic-concurrency token is stable
-- when completeness is recomputed in the background.
create function public.documents_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (to_jsonb(new) - 'missing_fields' - 'record_status' - 'updated_at' - 'search_vector')
     is distinct from (to_jsonb(old) - 'missing_fields' - 'record_status' - 'updated_at' - 'search_vector') then
    new.updated_at := now();
  end if;
  return new;
end $$;

create trigger documents_10_guard_code before update on public.documents
  for each row execute function public.guard_document_code();
create trigger documents_20_completeness before insert or update on public.documents
  for each row execute function public.compute_completeness();
create trigger documents_30_touch before update on public.documents
  for each row execute function public.documents_touch();

-- Changing a category's required fields recomputes its documents.
create function public.recompute_category_completeness() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.documents set missing_fields = missing_fields
  where category_code in (old.category_code, new.category_code);
  return null;
end $$;

create trigger required_field_rules_recompute after insert or update or delete on public.required_field_rules
  for each row execute function public.recompute_category_completeness();

-- ---------------------------------------------------------------- classification and registration

-- First active rule, in priority order, whose pattern (case-insensitive regex) matches.
create function public.classify_file(p_name text, p_folder_path text, p_text text default null)
returns table (category_code text, purpose_code text, rule_id bigint)
language sql stable set search_path = '' as $$
  select r.category_code, r.purpose_code, r.id
  from public.classification_rules r
  join public.categories c on c.code = r.category_code and c.is_active
  join public.purposes p on p.code = r.purpose_code and p.is_active
  where r.is_active
    and case r.match_on
      when 'filename' then p_name ~* r.pattern
      when 'folder_path' then coalesce(p_folder_path, '') ~* r.pattern
      when 'ocr_text' then coalesce(p_text, '') ~* r.pattern
    end
  order by r.priority, r.id
  limit 1
$$;

-- Registers a Drive file in one transaction: issues the code, inserts the document, marks the file.
create function public.register_document(
  p_drive_file_id text,
  p_category text,
  p_purpose text,
  p_code_status public.code_status default 'confirmed',
  p_title text default null,
  p_description text default null,
  p_document_date date default null
) returns public.documents
language plpgsql security definer set search_path = '' as $$
declare
  f public.drive_files;
  v_year integer;
  v_code record;
  d public.documents;
begin
  perform public.require_staff();

  select * into f from public.drive_files where drive_file_id = p_drive_file_id for update;
  if not found then
    raise exception 'Drive file % is not known. Run a sync first.', p_drive_file_id using errcode = 'P0002';
  end if;
  if f.registration_status = 'registered' or exists (select 1 from public.documents where drive_file_id = p_drive_file_id) then
    raise exception 'This file is already registered.' using errcode = '23505';
  end if;
  if f.registration_status in ('excluded', 'removed') or f.is_trashed then
    raise exception 'Excluded or removed files cannot be registered.' using errcode = '22023';
  end if;

  v_year := extract(year from coalesce(f.created_time, f.first_seen_at) at time zone 'Asia/Manila')::integer;
  select * into v_code from public.generate_document_code(p_category, p_purpose, v_year);

  perform set_config('app.code_change', 'on', true);
  insert into public.documents (
    drive_file_id, document_code, category_code, purpose_code, doc_year, sequence_no, code_status,
    title, description, document_date, registered_by, confirmed_at, confirmed_by
  ) values (
    p_drive_file_id, v_code.code, p_category, p_purpose, v_year, v_code.seq, p_code_status,
    coalesce(nullif(btrim(p_title), ''), regexp_replace(f.name, '\.[A-Za-z0-9]{1,5}$', '')),
    nullif(btrim(p_description), ''),
    p_document_date,
    auth.uid(),
    case when p_code_status = 'confirmed' then now() end,
    case when p_code_status = 'confirmed' then auth.uid() end
  ) returning * into d;
  perform set_config('app.code_change', 'off', true);

  update public.drive_files
  set registration_status = 'registered', app_properties_synced = false
  where drive_file_id = p_drive_file_id;

  return d;
end $$;

-- Called by the sync job for each new file, oldest first. Returns the resulting status.
create function public.auto_register_file(p_drive_file_id text) returns public.reg_status
language plpgsql security definer set search_path = '' as $$
declare
  f public.drive_files;
  m record;
begin
  if not public.is_system() then
    raise exception 'Only the sync job can auto-register files.' using errcode = '42501';
  end if;

  select * into f from public.drive_files where drive_file_id = p_drive_file_id;
  if not found or f.registration_status <> 'unclassified' or f.is_trashed then
    return f.registration_status;
  end if;

  if exists (select 1 from public.drive_folders where folder_id = f.parent_id and is_excluded) then
    update public.drive_files set registration_status = 'excluded' where drive_file_id = p_drive_file_id;
    return 'excluded';
  end if;

  select * into m from public.classify_file(f.name, f.folder_path);
  if m.category_code is null then
    return 'unclassified';
  end if;

  perform public.register_document(p_drive_file_id, m.category_code, m.purpose_code, 'provisional');
  return 'registered';
end $$;

-- Records Staff confirm a provisional code. p_expected_updated_at guards against concurrent edits.
create function public.confirm_document(p_document_id uuid, p_expected_updated_at timestamptz)
returns public.documents
language plpgsql security definer set search_path = '' as $$
declare
  d public.documents;
begin
  perform public.require_staff();
  select * into d from public.documents where id = p_document_id for update;
  if not found then
    raise exception 'Document not found.' using errcode = 'P0002';
  end if;
  if d.code_status = 'confirmed' then
    raise exception 'This code is already confirmed.' using errcode = '22023';
  end if;
  if d.updated_at <> p_expected_updated_at then
    raise exception 'Someone else changed this document. Reload it and try again.' using errcode = '40001';
  end if;

  perform set_config('app.code_change', 'on', true);
  update public.documents
  set code_status = 'confirmed', confirmed_at = now(), confirmed_by = auth.uid()
  where id = p_document_id returning * into d;
  perform set_config('app.code_change', 'off', true);
  return d;
end $$;

-- Retires a provisional code and issues a new, confirmed one for the corrected category/purpose.
-- The old code is kept in the audit log and is never reissued (counters only go up).
create function public.correct_document_code(
  p_document_id uuid, p_category text, p_purpose text, p_expected_updated_at timestamptz
) returns public.documents
language plpgsql security definer set search_path = '' as $$
declare
  d public.documents;
  v_code record;
begin
  perform public.require_staff();
  select * into d from public.documents where id = p_document_id for update;
  if not found then
    raise exception 'Document not found.' using errcode = 'P0002';
  end if;
  if d.code_status = 'confirmed' then
    raise exception 'A confirmed document code never changes.' using errcode = '42501';
  end if;
  if d.updated_at <> p_expected_updated_at then
    raise exception 'Someone else changed this document. Reload it and try again.' using errcode = '40001';
  end if;
  if (p_category, p_purpose) = (d.category_code, d.purpose_code) then
    raise exception 'Category and purpose are unchanged. Use Confirm instead.' using errcode = '22023';
  end if;

  select * into v_code from public.generate_document_code(p_category, p_purpose, d.doc_year);

  perform set_config('app.code_change', 'on', true);
  update public.documents
  set document_code = v_code.code, sequence_no = v_code.seq,
      category_code = p_category, purpose_code = p_purpose,
      code_status = 'confirmed', confirmed_at = now(), confirmed_by = auth.uid()
  where id = p_document_id returning * into d;
  perform set_config('app.code_change', 'off', true);

  update public.drive_files set app_properties_synced = false where drive_file_id = d.drive_file_id;
  return d;
end $$;

-- Takes a queued (unclassified) file out of the review queue for good.
create function public.exclude_file(p_drive_file_id text) returns public.drive_files
language plpgsql security definer set search_path = '' as $$
declare
  f public.drive_files;
begin
  perform public.require_staff();
  update public.drive_files set registration_status = 'excluded'
  where drive_file_id = p_drive_file_id and registration_status = 'unclassified'
  returning * into f;
  if not found then
    raise exception 'Only files waiting for classification can be excluded.' using errcode = '22023';
  end if;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, new_values)
  values (auth.uid(), 'FILE_EXCLUDED', 'drive_files', p_drive_file_id, jsonb_build_object('name', f.name));
  return f;
end $$;

-- ---------------------------------------------------------------- sync runs

-- Starts a run, or fails if one is already running. Runs stuck for 30 minutes are failed first.
create function public.begin_sync_run(p_trigger public.sync_trigger, p_full_rescan boolean default false)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_id bigint;
begin
  perform public.require_staff();

  update public.sync_runs
  set status = 'failed', finished_at = now(), error_message = 'Timed out: the run did not finish.'
  where status = 'running' and started_at < now() - interval '30 minutes';

  insert into public.sync_runs (trigger, triggered_by, full_rescan)
  values (p_trigger, auth.uid(), p_full_rescan)
  returning id into v_id;
  return v_id;
exception
  when unique_violation then
    raise exception 'A sync is already running. Try again when it finishes.' using errcode = '55P03';
end $$;

-- ---------------------------------------------------------------- secrets (server only)

-- Stores the Google refresh token in Vault and returns nothing to the caller.
create function public.set_drive_refresh_token(p_token text, p_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_secret uuid;
begin
  select refresh_token_secret_id into v_secret from public.drive_config where id = 1;
  if v_secret is null then
    v_secret := vault.create_secret(p_token, 'drive_refresh_token', 'Google Drive OAuth refresh token');
  else
    perform vault.update_secret(v_secret, p_token);
  end if;

  insert into public.drive_config (id, refresh_token_secret_id, google_account_email, status, status_message)
  values (1, v_secret, p_email, 'authorized', null)
  on conflict (id) do update
    set refresh_token_secret_id = excluded.refresh_token_secret_id,
        google_account_email = excluded.google_account_email,
        status = case when public.drive_config.root_id is null then 'authorized' else 'connected' end,
        status_message = null;
end $$;

create function public.get_drive_refresh_token() returns text
language sql stable security definer set search_path = '' as $$
  select s.decrypted_secret
  from vault.decrypted_secrets s
  join public.drive_config c on c.refresh_token_secret_id = s.id
  where c.id = 1
$$;

-- Looks up an auth user by email, so the Administrator can add people who already tried to sign in.
create function public.auth_user_id_by_email(p_email text) returns uuid
language sql stable security definer set search_path = '' as $$
  select id from auth.users where lower(email) = lower(p_email) limit 1
$$;

-- ---------------------------------------------------------------- views and read RPCs

create view public.incomplete_documents with (security_invoker = true) as
select d.id, d.document_code, d.title, d.category_code, d.purpose_code, d.code_status,
       d.missing_fields, d.updated_at, d.registered_at
from public.documents d
join public.drive_files f on f.drive_file_id = d.drive_file_id
where d.record_status = 'incomplete' and f.registration_status = 'registered';

create view public.dashboard_summary with (security_invoker = true) as
select
  (select count(*) from public.documents d join public.drive_files f using (drive_file_id)
    where f.registration_status = 'registered') as total_documents,
  (select count(*) from public.drive_files where registration_status = 'unclassified' and not is_trashed)
    as needs_classification,
  (select count(*) from public.documents d join public.drive_files f using (drive_file_id)
    where f.registration_status = 'registered' and d.code_status = 'provisional') as provisional_codes,
  (select count(*) from public.incomplete_documents) as incomplete_records,
  (select count(*) from public.generated_reports
    where status = 'generated'
      and generated_at >= date_trunc('month', now() at time zone 'Asia/Manila') at time zone 'Asia/Manila')
    as reports_this_month;

-- Counts per category and purpose (including zero counts for active codes).
create function public.dashboard_breakdown()
returns table (kind text, code text, name text, total bigint)
language sql stable set search_path = '' as $$
  select 'category', c.code, c.name, count(d.id)
  from public.categories c
  left join (public.documents d join public.drive_files f
    on f.drive_file_id = d.drive_file_id and f.registration_status = 'registered')
    on d.category_code = c.code
  where c.is_active
  group by c.code, c.name
  union all
  select 'purpose', p.code, p.name, count(d.id)
  from public.purposes p
  left join (public.documents d join public.drive_files f
    on f.drive_file_id = d.drive_file_id and f.registration_status = 'registered')
    on d.purpose_code = p.code
  where p.is_active
  group by p.code, p.name
  order by 1, 2
$$;

-- Masterlist search. Codes match exactly or by prefix; title/description by word prefix.
-- Runs as the caller, so RLS applies.
create function public.search_documents(
  p_query text default null,
  p_category text default null,
  p_purpose text default null,
  p_code_status public.code_status default null,
  p_record_status public.record_status default null,
  p_include_removed boolean default false,
  p_doc_from date default null,
  p_doc_to date default null,
  p_reg_from timestamptz default null,
  p_reg_to timestamptz default null,
  p_sort text default 'registered_at',
  p_desc boolean default true,
  p_limit integer default 25,
  p_offset integer default 0
) returns table (
  id uuid, document_code text, title text, description text, category_code text, purpose_code text,
  code_status public.code_status, record_status public.record_status, missing_fields text[],
  document_date date, registered_at timestamptz, updated_at timestamptz,
  drive_file_id text, file_name text, mime_type text, web_view_link text, folder_path text,
  registration_status public.reg_status, total_count bigint
)
language plpgsql stable set search_path = '' as $$
declare
  q text := nullif(btrim(p_query), '');
  words text[];
  ts tsquery;
begin
  if p_sort not in ('registered_at', 'document_code', 'title', 'document_date', 'category_code', 'purpose_code') then
    raise exception 'Unsupported sort column.' using errcode = '22023';
  end if;

  if q is not null then
    select array_agg(w) into words
    from regexp_split_to_table(lower(q), '[^[:alnum:]]+') w where w <> '';
    if words is not null then
      ts := to_tsquery('simple', array_to_string(array(select w || ':*' from unnest(words) w), ' & '));
    end if;
  end if;

  return query execute format($q$
    select d.id, d.document_code, d.title, d.description, d.category_code, d.purpose_code,
           d.code_status, d.record_status, d.missing_fields, d.document_date, d.registered_at, d.updated_at,
           f.drive_file_id, f.name, f.mime_type, f.web_view_link, f.folder_path, f.registration_status,
           count(*) over ()
    from public.documents d
    join public.drive_files f on f.drive_file_id = d.drive_file_id
    where ($1::text is null or d.document_code like replace(replace(replace(upper($1), '\', '\\'), '%%', '\%%'), '_', '\_') || '%%' or ($2::tsquery is not null and d.search_vector @@ $2))
      and ($3::text is null or d.category_code = $3)
      and ($4::text is null or d.purpose_code = $4)
      and ($5::public.code_status is null or d.code_status = $5)
      and ($6::public.record_status is null or d.record_status = $6)
      and ($7 or f.registration_status = 'registered')
      and ($8::date is null or d.document_date >= $8)
      and ($9::date is null or d.document_date <= $9)
      and ($10::timestamptz is null or d.registered_at >= $10)
      and ($11::timestamptz is null or d.registered_at <= $11)
    order by %I %s nulls last, d.id
    limit $12 offset $13
  $q$, p_sort, case when p_desc then 'desc' else 'asc' end)
  using q, ts, p_category, p_purpose, p_code_status, p_record_status, p_include_removed,
        p_doc_from, p_doc_to, p_reg_from, p_reg_to, least(greatest(p_limit, 1), 5000), greatest(p_offset, 0);
end $$;

-- ---------------------------------------------------------------- audit triggers

create trigger audit_profiles after insert or update or delete on public.profiles
  for each row execute function public.audit_row_change('id');
create trigger audit_categories after insert or update or delete on public.categories
  for each row execute function public.audit_row_change('code');
create trigger audit_purposes after insert or update or delete on public.purposes
  for each row execute function public.audit_row_change('code');
create trigger audit_required_field_rules after insert or update or delete on public.required_field_rules
  for each row execute function public.audit_row_change('id');
create trigger audit_classification_rules after insert or update or delete on public.classification_rules
  for each row execute function public.audit_row_change('id');
create trigger audit_drive_config after insert or update or delete on public.drive_config
  for each row execute function public.audit_row_change('id');
create trigger audit_documents after insert or update or delete on public.documents
  for each row execute function public.audit_row_change('id');
create trigger audit_report_templates after insert or update or delete on public.report_templates
  for each row execute function public.audit_row_change('id');
create trigger audit_template_fields after insert or update or delete on public.template_fields
  for each row execute function public.audit_row_change('id');

create trigger drive_config_updated_at before update on public.drive_config
  for each row execute function public.set_updated_at();
create trigger report_templates_updated_at before update on public.report_templates
  for each row execute function public.set_updated_at();
create trigger generated_reports_updated_at before update on public.generated_reports
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------- function privileges

-- Postgres grants EXECUTE to PUBLIC by default; take it back and grant only what each caller needs.
revoke execute on all functions in schema public from public, anon;

grant execute on function
  public.app_role(), public.is_admin(), public.is_staff_or_admin(), public.is_system(),
  public.require_staff(),
  public.generate_document_code(text, text, integer, text),
  public.classify_file(text, text, text),
  public.register_document(text, text, text, public.code_status, text, text, date),
  public.confirm_document(uuid, timestamptz),
  public.correct_document_code(uuid, text, text, timestamptz),
  public.exclude_file(text),
  public.begin_sync_run(public.sync_trigger, boolean),
  public.dashboard_breakdown(),
  public.search_documents(text, text, text, public.code_status, public.record_status, boolean, date, date, timestamptz, timestamptz, text, boolean, integer, integer)
to authenticated;

-- Server-only: secrets, auth lookups and the sync job's auto-registration.
revoke execute on function
  public.set_drive_refresh_token(text, text), public.get_drive_refresh_token(),
  public.auth_user_id_by_email(text), public.auto_register_file(text)
from authenticated;
grant execute on all functions in schema public to service_role;

alter default privileges in schema public revoke execute on functions from public, anon;

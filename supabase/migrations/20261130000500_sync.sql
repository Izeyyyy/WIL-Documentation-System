-- Database side of the Drive scan and sync (UC-1.5, UC-2.1, UC-2.2). Called by the sync engine
-- with the service role only. Records are never deleted: removed files are flagged.

alter table public.sync_runs add column files_seen integer not null default 0;

create function public.require_system() returns void
language plpgsql stable set search_path = '' as $$
begin
  if not public.is_system() then
    raise exception 'Only the sync job can do this.' using errcode = '42501';
  end if;
end $$;

-- Recomputes folder paths and exclusion from the configured root. Folders no longer reachable
-- from the root (moved out, trashed) are flagged removed, and so are the files inside them.
-- Unclassified files under excluded folders become excluded. Returns files newly removed.
create function public.sync_refresh_tree(p_run_id bigint) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  cfg public.drive_config;
  v_removed integer;
begin
  perform public.require_system();
  select * into cfg from public.drive_config where id = 1;

  with recursive tree as (
    select f.folder_id, f.name::text as path, f.folder_id = any (cfg.excluded_folder_ids) as excluded
    from public.drive_folders f
    where f.parent_id = cfg.root_id and not f.is_removed
    union all
    select f.folder_id, t.path || '/' || f.name, t.excluded or f.folder_id = any (cfg.excluded_folder_ids)
    from public.drive_folders f join tree t on f.parent_id = t.folder_id
    where not f.is_removed
  ), upd as (
    update public.drive_folders d
    set folder_path = coalesce(t.path, d.folder_path),
        is_excluded = coalesce(t.excluded, d.is_excluded),
        is_removed = t.folder_id is null
    from public.drive_folders d2
    left join tree t on t.folder_id = d2.folder_id
    where d.folder_id = d2.folder_id
    returning d.folder_id
  )
  select count(*) into v_removed from upd;

  update public.drive_files f
  set folder_path = d.folder_path
  from public.drive_folders d
  where f.parent_id = d.folder_id and f.folder_path is distinct from d.folder_path;

  update public.drive_files f
  set registration_status = 'excluded'
  from public.drive_folders d
  where f.parent_id = d.folder_id and d.is_excluded and f.registration_status = 'unclassified';

  update public.drive_files f
  set registration_status = 'removed', removed_at = now(), last_sync_id = p_run_id
  from public.drive_folders d
  where f.parent_id = d.folder_id and d.is_removed and f.registration_status <> 'removed';
  get diagnostics v_removed = row_count;
  return v_removed;
end $$;

-- p_folders: [{id, name, parentId, removed}]. Removed entries only need the id. Call sync_refresh_tree afterwards.
create function public.sync_upsert_folders(p_folders jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_system();
  update public.drive_folders d set is_removed = true
  from jsonb_to_recordset(p_folders) as x(id text, removed boolean)
  where d.folder_id = x.id and coalesce(x.removed, false);

  insert into public.drive_folders as d (folder_id, name, parent_id, folder_path)
  select x.id, x.name, x."parentId", x.name
  from jsonb_to_recordset(p_folders) as x(id text, name text, "parentId" text, removed boolean)
  where not coalesce(x.removed, false)
  on conflict (folder_id) do update
    set name = excluded.name, parent_id = excluded.parent_id, is_removed = false;
end $$;

-- Full rescan: folders not seen are removed.
create function public.sync_replace_folders(p_seen text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_system();
  update public.drive_folders set is_removed = true where not (folder_id = any (p_seen)) and not is_removed;
end $$;

-- Upserts file metadata (no content) and registers new files oldest first.
-- p_files: [{id, name, mimeType, parentId, createdTime, modifiedTime, size, webViewLink, trashed}]
create function public.sync_upsert_files(p_run_id bigint, p_files jsonb)
returns table (added integer, updated integer, removed integer, registered integer)
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  old public.drive_files;
  cfg public.drive_config;
  v_path text;
  v_added integer := 0;
  v_updated integer := 0;
  v_removed integer := 0;
  v_registered integer := 0;
begin
  perform public.require_system();
  select * into cfg from public.drive_config where id = 1;

  for r in
    select * from jsonb_to_recordset(p_files) as x(
      id text, name text, "mimeType" text, "parentId" text, "createdTime" timestamptz,
      "modifiedTime" timestamptz, size bigint, "webViewLink" text, trashed boolean)
    order by x."createdTime" nulls last, x.id
  loop
    v_path := case when r."parentId" = cfg.root_id then ''
                   else (select folder_path from public.drive_folders where folder_id = r."parentId") end;
    select * into old from public.drive_files where drive_file_id = r.id for update;

    if not found then
      continue when coalesce(r.trashed, false);
      insert into public.drive_files (drive_file_id, name, mime_type, size_bytes, web_view_link, parent_id, folder_path,
                                      created_time, modified_time, last_sync_id)
      values (r.id, r.name, r."mimeType", r.size, r."webViewLink", r."parentId", v_path, r."createdTime", r."modifiedTime", p_run_id);
      v_added := v_added + 1;
      if public.auto_register_file(r.id) = 'registered' then
        v_registered := v_registered + 1;
      end if;
      continue;
    end if;

    if (old.name, old.size_bytes, old.modified_time, old.parent_id, old.web_view_link, old.is_trashed)
       is distinct from (r.name, r.size, r."modifiedTime", r."parentId", r."webViewLink", coalesce(r.trashed, false)) then
      v_updated := v_updated + 1;
    end if;

    update public.drive_files set
      name = r.name, mime_type = r."mimeType", size_bytes = r.size, web_view_link = r."webViewLink",
      parent_id = r."parentId", folder_path = v_path, modified_time = r."modifiedTime",
      is_trashed = coalesce(r.trashed, false), last_sync_id = p_run_id,
      registration_status = case
        when coalesce(r.trashed, false) then 'removed'::public.reg_status
        when old.registration_status = 'removed' then
          case when exists (select 1 from public.documents where drive_file_id = r.id)
               then 'registered'::public.reg_status else 'unclassified'::public.reg_status end
        else old.registration_status end,
      removed_at = case when coalesce(r.trashed, false) then coalesce(old.removed_at, now()) else null end
    where drive_file_id = r.id;

    if coalesce(r.trashed, false) and old.registration_status <> 'removed' then
      v_removed := v_removed + 1;
    end if;
  end loop;

  return query select v_added, v_updated, v_removed, v_registered;
end $$;

-- Flags files as removed (deleted, or moved out of the root in folder mode). Unknown ids are ignored.
create function public.sync_mark_removed(p_run_id bigint, p_ids text[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v integer;
begin
  perform public.require_system();
  update public.drive_files set registration_status = 'removed', removed_at = now(), last_sync_id = p_run_id
  where drive_file_id = any (p_ids) and registration_status <> 'removed';
  get diagnostics v = row_count;
  return v;
end $$;

-- Full rescan: every known file not seen is removed.
create function public.sync_mark_missing(p_run_id bigint, p_seen text[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v integer;
begin
  perform public.require_system();
  update public.drive_files set registration_status = 'removed', removed_at = now(), last_sync_id = p_run_id
  where not (drive_file_id = any (p_seen)) and registration_status <> 'removed';
  get diagnostics v = row_count;
  return v;
end $$;

create function public.sync_progress(p_run_id bigint, p_seen integer, p_added integer, p_updated integer, p_removed integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_system();
  update public.sync_runs
  set files_seen = p_seen, files_added = p_added, files_updated = p_updated, files_removed = p_removed
  where id = p_run_id;
end $$;

-- Ends a run. Only a successful run stores the new page token; a failed run keeps the old one.
create function public.finish_sync_run(
  p_run_id bigint, p_succeeded boolean, p_token text, p_warning text, p_error text
) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_system();
  update public.sync_runs
  set status = case when p_succeeded then 'succeeded' else 'failed' end,
      finished_at = now(), warning = p_warning, error_message = p_error
  where id = p_run_id;
  if p_succeeded then
    update public.drive_config set start_page_token = p_token, last_synced_at = now() where id = 1;
  end if;
end $$;

create function public.mark_drive_needs_reconnect(p_message text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_system();
  update public.drive_config set status = 'needs_reconnect', status_message = p_message where id = 1;
end $$;

-- Codes still to be written to appProperties (new, corrected, or a write that failed earlier).
create function public.pending_app_properties(p_limit integer) returns table (drive_file_id text, document_code text)
language sql stable security definer set search_path = '' as $$
  select f.drive_file_id, d.document_code
  from public.drive_files f join public.documents d on d.drive_file_id = f.drive_file_id
  where not f.app_properties_synced and f.registration_status = 'registered' and not f.is_trashed
  order by d.registered_at
  limit p_limit
$$;

create function public.mark_app_properties_written(p_drive_file_id text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_system();
  update public.drive_files set app_properties_synced = true where drive_file_id = p_drive_file_id;
end $$;

revoke execute on function
  public.require_system(), public.sync_refresh_tree(bigint), public.sync_upsert_folders(jsonb),
  public.sync_replace_folders(text[]), public.sync_upsert_files(bigint, jsonb), public.sync_mark_removed(bigint, text[]),
  public.sync_mark_missing(bigint, text[]), public.sync_progress(bigint, integer, integer, integer, integer),
  public.finish_sync_run(bigint, boolean, text, text, text), public.mark_drive_needs_reconnect(text),
  public.pending_app_properties(integer), public.mark_app_properties_written(text)
from public, anon, authenticated;
grant execute on all functions in schema public to service_role;

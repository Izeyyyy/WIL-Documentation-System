-- Run with: supabase test db   (runs as postgres = system caller)
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

update public.drive_config set root_id = 'root', drive_mode = 'folder', excluded_folder_ids = array['priv'], start_page_token = 'old' where id = 1;
insert into public.classification_rules (pattern, match_on, category_code, purpose_code) values ('report', 'filename', 'EVT', 'A2');
select public.begin_sync_run('initial') as run \gset

select public.sync_upsert_folders('[
  {"id":"ev","name":"Events","parentId":"root"},
  {"id":"sl","name":"SpotLab","parentId":"ev"},
  {"id":"priv","name":"Private","parentId":"root"},
  {"id":"deep","name":"Deep","parentId":"priv"}]');
select public.sync_refresh_tree(:run);

select is((select folder_path from public.drive_folders where folder_id = 'sl'), 'Events/SpotLab', 'nested folder path');
select is((select is_excluded from public.drive_folders where folder_id = 'deep'), true, 'exclusion propagates to sub-folders');

select is(
  (select row(added, updated, removed, registered)::text from public.sync_upsert_files(:run, '[
    {"id":"a","name":"Event report.pdf","mimeType":"application/pdf","parentId":"sl","createdTime":"2026-02-01T00:00:00Z"},
    {"id":"b","name":"Notes.docx","mimeType":"application/pdf","parentId":"root","createdTime":"2026-01-01T00:00:00Z"},
    {"id":"c","name":"Salary report.pdf","mimeType":"application/pdf","parentId":"deep","createdTime":"2026-01-05T00:00:00Z"},
    {"id":"t","name":"trashed.pdf","mimeType":"application/pdf","parentId":"root","createdTime":"2026-01-05T00:00:00Z","trashed":true}]')),
  '(3,0,0,1)', 'three new files, trashed new file skipped, one matched a rule');
select is((select folder_path from public.drive_files where drive_file_id = 'a'), 'Events/SpotLab', 'file gets its folder path');
select is((select registration_status from public.drive_files where drive_file_id = 'a'), 'registered'::public.reg_status, 'matching file auto-registered');
select is((select code_status from public.documents where drive_file_id = 'a'), 'provisional'::public.code_status, 'with a provisional code');
select is((select registration_status from public.drive_files where drive_file_id = 'b'), 'unclassified'::public.reg_status, 'no rule -> Needs Classification');
select is((select registration_status from public.drive_files where drive_file_id = 'c'), 'excluded'::public.reg_status, 'file deep in an excluded folder is never coded even when a rule matches');

-- Rename + trash, then restore.
select is((select row(added, updated, removed)::text from public.sync_upsert_files(:run,
  '[{"id":"a","name":"Event report v2.pdf","mimeType":"application/pdf","parentId":"sl","createdTime":"2026-02-01T00:00:00Z","trashed":true}]')),
  '(0,1,1)', 'trashed file counted as updated and removed');
select is((select registration_status from public.drive_files where drive_file_id = 'a'), 'removed'::public.reg_status, 'trashed -> removed');
select ok(exists (select 1 from public.documents where drive_file_id = 'a'), 'the document record is kept');
select public.sync_upsert_files(:run, '[{"id":"a","name":"Event report v2.pdf","mimeType":"application/pdf","parentId":"sl","createdTime":"2026-02-01T00:00:00Z"}]');
select is((select registration_status from public.drive_files where drive_file_id = 'a'), 'registered'::public.reg_status, 'restored from trash -> registered again');

-- Folder moved out of the root (folder mode): its files are removed.
select public.sync_upsert_folders('[{"id":"ev","removed":true}]');
select is(public.sync_refresh_tree(:run), 1, 'one file inside the moved-out folder tree is removed');
select is((select is_removed from public.drive_folders where folder_id = 'sl'), true, 'sub-folders of a removed folder are removed');

-- Failed run keeps the token; succeeded run stores it.
select public.finish_sync_run(:run, false, 'new-token', null, 'boom');
select is((select start_page_token from public.drive_config), 'old', 'failed run keeps the old token');
select public.begin_sync_run('manual') as run2 \gset
select public.finish_sync_run(:run2, true, 'new-token', null, null);
select is((select start_page_token from public.drive_config), 'new-token', 'successful run stores the new token');

-- Scheduler: due only when connected and no run started within the interval.
update public.drive_config set status = 'connected', poll_interval_minutes = 15 where id = 1;
select is(public.sync_due(), false, 'not due right after a run');
update public.sync_runs set started_at = now() - interval '16 minutes';
select is(public.sync_due(), true, 'due once the interval has passed');
update public.drive_config set status = 'needs_reconnect' where id = 1;
select is(public.sync_due(), false, 'never due while the connection needs an Administrator');

select * from finish();
rollback;

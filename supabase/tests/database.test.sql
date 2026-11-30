-- Run with: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(51);

-- ---------------------------------------------------------------- fixtures (as postgres)

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@example.com'),
  ('00000000-0000-0000-0000-0000000000a2', 'admin2@example.com'),
  ('00000000-0000-0000-0000-0000000000b1', 'staff@example.com'),
  ('00000000-0000-0000-0000-0000000000c1', 'viewer@example.com'),
  ('00000000-0000-0000-0000-0000000000d1', 'gone@example.com');
insert into public.profiles (id, email, role, is_active) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@example.com', 'admin', true),
  ('00000000-0000-0000-0000-0000000000b1', 'staff@example.com', 'staff', true),
  ('00000000-0000-0000-0000-0000000000c1', 'viewer@example.com', 'viewer', true),
  ('00000000-0000-0000-0000-0000000000d1', 'gone@example.com', 'admin', false);

insert into public.drive_folders (folder_id, name, parent_id, folder_path, is_excluded) values
  ('fold-ok', 'Events', 'root', 'Events', false),
  ('fold-x', 'Private', 'root', 'Private', true);
insert into public.drive_files (drive_file_id, name, parent_id, folder_path, created_time) values
  ('f1', 'Launch Report.pdf', 'fold-ok', 'Events', '2025-12-31 17:00:00+00'), -- 2026-01-01 in Manila
  ('f2', 'Secret.pdf', 'fold-x', 'Private', '2026-03-01'),
  ('f3', 'Unknown thing.docx', 'fold-ok', 'Events', '2026-03-02'),
  ('f4', 'Another.pdf', 'fold-ok', 'Events', '2026-03-03'),
  ('f5', 'Queued.pdf', 'fold-ok', 'Events', '2026-03-04');

create function pg_temp.act_as(p_id uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
$$;

-- ---------------------------------------------------------------- seed

select is((select count(*)::int from public.categories), 8, '8 categories seeded');
select is((select count(*)::int from public.purposes), 13, '13 purposes seeded');
select is((select count(*)::int from public.classification_rules), 0, 'no classification rules seeded');
select is((select count(*)::int from public.required_field_rules where field_name = 'title'), 8, 'title required for every category');

-- ---------------------------------------------------------------- codes

select is((select code from public.generate_document_code('EVT', 'A0', 2026)), 'WIL-EVT-A0-2026-001', 'first code');
select is((select code from public.generate_document_code('EVT', 'A0', 2026)), 'WIL-EVT-A0-2026-002', 'sequence increments');
select is((select code from public.generate_document_code('EVT', 'A1', 2026)), 'WIL-EVT-A1-2026-001', 'separate sequence per purpose');
select is((select code from public.generate_document_code('EVT', 'A0', 2025)), 'WIL-EVT-A0-2025-001', 'separate sequence per year');
insert into public.sequence_counters values ('FIN', 'C1', 2026, 999);
select throws_like($$ select public.generate_document_code('FIN', 'C1', 2026) $$, '%capped at 999%', 'code 1000 is refused');
update public.categories set is_active = false where code = 'TPL';
select throws_like($$ select public.generate_document_code('TPL', 'A0', 2026) $$, '%missing or inactive%', 'inactive category refused');
update public.categories set is_active = true where code = 'TPL';

-- ---------------------------------------------------------------- classification and registration

insert into public.classification_rules (pattern, match_on, category_code, purpose_code, priority)
values ('report', 'filename', 'EVT', 'A2', 10), ('.*', 'folder_path', 'ADM', 'B1', 99);
select throws_like($$ insert into public.classification_rules (pattern, match_on, category_code, purpose_code) values ('([', 'filename', 'EVT', 'A0') $$,
  '%regular expression%', 'invalid regex rejected');
update public.categories set is_active = false where code = 'MED';
select throws_like($$ insert into public.classification_rules (pattern, match_on, category_code, purpose_code) values ('x', 'filename', 'MED', 'A0') $$,
  '%inactive category%', 'rule may not use an inactive code');
update public.categories set is_active = true where code = 'MED';

select is(public.auto_register_file('f1'), 'registered'::public.reg_status, 'matching file is registered');
select is((select document_code from public.documents where drive_file_id = 'f1'), 'WIL-EVT-A2-2026-001', 'year comes from creation date in Asia/Manila');
select is((select code_status from public.documents where drive_file_id = 'f1'), 'provisional'::public.code_status, 'auto code is provisional');
select is((select title from public.documents where drive_file_id = 'f1'), 'Launch Report', 'title from file name');
select is((select app_properties_synced from public.drive_files where drive_file_id = 'f1'), false, 'appProperties write is pending');
select is(public.auto_register_file('f2'), 'excluded'::public.reg_status, 'file in excluded folder is never registered');
select throws_like($$ select public.register_document('f2', 'EVT', 'A0') $$, '%Excluded or removed%', 'excluded file cannot be registered by hand');
select throws_like($$ select public.register_document('f1', 'EVT', 'A0') $$, '%already registered%', 'already-registered file refused');
delete from public.classification_rules;
select is(public.auto_register_file('f3'), 'unclassified'::public.reg_status, 'unmatched file waits in Needs Classification');

-- ---------------------------------------------------------------- document integrity

update public.documents set title = '  ' where drive_file_id = 'f1';
select is((select missing_fields from public.documents where drive_file_id = 'f1'), array['title'], 'blank title is missing');
select is((select record_status from public.documents where drive_file_id = 'f1'), 'incomplete'::public.record_status, 'record becomes incomplete');
insert into public.required_field_rules (category_code, field_name) values ('EVT', 'description');
select is((select missing_fields from public.documents where drive_file_id = 'f1'), array['description', 'title'], 'new required field recomputes existing records');
delete from public.required_field_rules where category_code = 'EVT' and field_name = 'description';

select throws_like($$ update public.documents set category_code = 'ADM' where drive_file_id = 'f1' $$,
  '%provisional code%', 'provisional category changes only through Correct');
select throws_like($$ update public.documents set document_code = 'X' where drive_file_id = 'f1' $$,
  '%Correct action%', 'code columns are not directly editable');

select is(
  (select document_code from public.correct_document_code(
    (select id from public.documents where drive_file_id = 'f1'), 'ADM', 'B2',
    (select updated_at from public.documents where drive_file_id = 'f1'))),
  'WIL-ADM-B2-2026-001', 'correct issues a new confirmed code');
select is((select code_status from public.documents where drive_file_id = 'f1'), 'confirmed'::public.code_status, 'corrected code is confirmed');
select ok(exists (select 1 from public.audit_logs where entity_type = 'documents' and old_values ->> 'document_code' = 'WIL-EVT-A2-2026-001'),
  'retired code is kept in the audit log');
select throws_like($$ update public.documents set document_code = 'X' where drive_file_id = 'f1' $$,
  '%confirmed document code never changes%', 'confirmed code is immutable');
update public.documents set category_code = 'FIN' where drive_file_id = 'f1';
select is((select document_code from public.documents where drive_file_id = 'f1'), 'WIL-ADM-B2-2026-001', 'reclassifying a confirmed document keeps its code');

-- ---------------------------------------------------------------- audit log is append-only

select throws_like($$ update public.audit_logs set action = 'x' $$, '%append-only%', 'audit UPDATE blocked');
select throws_like($$ delete from public.audit_logs $$, '%append-only%', 'audit DELETE blocked');
select throws_like($$ truncate public.audit_logs $$, '%append-only%', 'audit TRUNCATE blocked');
set local role service_role;
select throws_like($$ delete from public.audit_logs $$, '%append-only%', 'audit DELETE blocked for service_role');
reset role;

-- ---------------------------------------------------------------- last admin, single sync

select throws_like($$ update public.profiles set role = 'staff' where id = '00000000-0000-0000-0000-0000000000a1' $$,
  '%last active Administrator%', 'last admin cannot be demoted');
select throws_like($$ update public.profiles set is_active = false where id = '00000000-0000-0000-0000-0000000000a1' $$,
  '%last active Administrator%', 'last admin cannot be deactivated');

select ok(public.begin_sync_run('manual') > 0, 'sync run starts');
select throws_like($$ select public.begin_sync_run('scheduled') $$, '%already running%', 'second concurrent run refused');

-- ---------------------------------------------------------------- RLS: viewer

set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c1');
select is((select count(*)::int from public.documents), 1, 'viewer reads documents');
select is((select count(*)::int from public.audit_logs), 0, 'viewer cannot read audit logs');
select is((select count(*)::int from public.report_templates), 0, 'viewer cannot read templates');
select throws_like($$ select public.register_document('f4', 'EVT', 'A0') $$, '%Only Records Staff%', 'viewer cannot register');
update public.documents set title = 'hacked';
select is((select count(*)::int from public.documents where title = 'hacked'), 0, 'viewer cannot edit documents');

-- ---------------------------------------------------------------- RLS: staff

select pg_temp.act_as('00000000-0000-0000-0000-0000000000b1');
select is((select document_code from public.register_document('f4', 'EVT', 'A3')), 'WIL-EVT-A3-2026-001', 'staff registers a queued file');
select throws_like($$ insert into public.categories (code, name) values ('ZZZ', 'x') $$, '%row-level security%', 'staff cannot add categories');
select is((select count(*)::int from public.audit_logs), 0, 'staff cannot read audit logs');
select throws_like($$ insert into public.audit_logs (action) values ('forged') $$, '%row-level security%', 'staff cannot write audit logs');

-- ---------------------------------------------------------------- RLS: inactive admin and admin

select pg_temp.act_as('00000000-0000-0000-0000-0000000000d1');
select is((select count(*)::int from public.documents), 0, 'inactive profile sees nothing');

select pg_temp.act_as('00000000-0000-0000-0000-0000000000a1');
select ok((select count(*) from public.audit_logs) > 0, 'admin reads audit logs');
select is((select total_count::int from public.search_documents('wil-evt-a3') limit 1), 1, 'search by code prefix');
reset role;

select * from finish();
rollback;

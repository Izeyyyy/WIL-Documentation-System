-- Performance check (NFR-PE-01 / FR-3.1.5): 5,000 synthetic documents, then search_documents timed
-- as an authenticated Records Staff user, so RLS cost is included. Local database only; everything
-- runs in one transaction and is rolled back.
--   psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -f supabase/perf/seed-and-measure.sql
\set QUIET on
\pset footer off
begin;

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000ef', 'perf-staff@example.com');
insert into public.profiles (id, email, role) values ('00000000-0000-0000-0000-0000000000ef', 'perf-staff@example.com', 'staff');

-- 5,000 files and documents spread over categories, purposes and two years.
with cats as (select array_agg(code order by code) c from public.categories),
     purs as (select array_agg(code order by code) p from public.purposes)
insert into public.drive_files (drive_file_id, name, mime_type, created_time, registration_status)
select 'perf-' || g, 'Perf file ' || g || '.pdf', 'application/pdf', timestamptz '2025-01-01' + (g || ' hours')::interval, 'registered'
from generate_series(1, 5000) g;

with cats as (select array_agg(code order by code) c from public.categories),
     purs as (select array_agg(code order by code) p from public.purposes),
     rows as (
       select g, (select c from cats)[1 + g % 8] cat, (select p from purs)[1 + g % 13] pur, 2025 + g % 2 yr from generate_series(1, 5000) g
     ),
     numbered as (select *, row_number() over (partition by cat, pur, yr order by g) seq from rows)
insert into public.documents (drive_file_id, document_code, category_code, purpose_code, doc_year, sequence_no, code_status,
                              title, description, document_date, registered_at)
select 'perf-' || g, format('WIL-%s-%s-%s-%s', cat, pur, yr, lpad(seq::text, 3, '0')), cat, pur, yr, seq,
       case when g % 3 = 0 then 'confirmed' else 'provisional' end::public.code_status,
       (array['Event accomplishment report', 'Student submission', 'Liquidation report', 'Attendance sheet', 'Pubmat'])[1 + g % 5] || ' ' || g,
       case when g % 4 = 0 then null else 'Synthetic description for the performance study, item ' || g end,
       date '2025-01-01' + (g % 700), timestamptz '2025-01-01' + (g || ' hours')::interval
from numbered;
analyze public.documents;
analyze public.drive_files;

create temp table timings (query text, ms numeric);
grant all on timings to authenticated;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000ef","role":"authenticated"}', true);

do $$
declare
  q record;
  t0 timestamptz;
  i integer;
begin
  for q in select * from (values
    ('code prefix', $a$select * from public.search_documents(p_query => 'WIL-EVT-A2')$a$),
    ('word search', $a$select * from public.search_documents(p_query => 'liquidation')$a$),
    ('word prefix + filter', $a$select * from public.search_documents(p_query => 'attend', p_category => 'ARC')$a$),
    ('filters + date range', $a$select * from public.search_documents(p_purpose => 'B3', p_doc_from => '2025-03-01', p_doc_to => '2025-12-31', p_code_status => 'confirmed')$a$),
    ('no filter, page 1', $a$select * from public.search_documents()$a$),
    ('no filter, page 150', $a$select * from public.search_documents(p_offset => 3725)$a$),
    ('sort by title', $a$select * from public.search_documents(p_sort => 'title', p_desc => false)$a$),
    -- Summing the columns forces every count; count(*) over the view would let the planner skip them.
    ('dashboard view', $a$select total_documents + needs_classification + provisional_codes + incomplete_records + reports_this_month from public.dashboard_summary$a$),
    ('dashboard breakdown', $a$select * from public.dashboard_breakdown()$a$)
  ) v(name, sql) loop
    for i in 1..20 loop
      t0 := clock_timestamp();
      -- "x is not null" makes Postgres evaluate every column of every row.
      execute 'select count(*) from (' || q.sql || ') x where x is not null';
      insert into timings values (q.name, extract(epoch from clock_timestamp() - t0) * 1000);
    end loop;
  end loop;
end $$;

reset role;
\echo 'Rows searched:'
select count(*) as documents from public.documents;
\echo 'Timings in ms (20 runs each, as an RLS-checked Records Staff user):'
select query, round(percentile_cont(0.5) within group (order by ms)::numeric, 1) as p50_ms,
       round(percentile_cont(0.95) within group (order by ms)::numeric, 1) as p95_ms,
       round(max(ms), 1) as max_ms
from timings group by query order by p95_ms desc;
select round(percentile_cont(0.95) within group (order by ms)::numeric, 1) as overall_search_p95_ms
from timings where query not like 'dashboard%';
rollback;

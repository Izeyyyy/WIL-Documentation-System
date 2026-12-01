-- Row Level Security on every table. Helpers return false for inactive or missing profiles,
-- so deactivating a profile removes all access at the database too.
-- Writes that need extra rules (codes, registration, sync) go through security-definer RPCs.

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.purposes enable row level security;
alter table public.required_field_rules enable row level security;
alter table public.classification_rules enable row level security;
alter table public.sequence_counters enable row level security;
alter table public.drive_config enable row level security;
alter table public.sync_runs enable row level security;
alter table public.drive_folders enable row level security;
alter table public.drive_files enable row level security;
alter table public.documents enable row level security;
alter table public.ocr_results enable row level security;
alter table public.report_templates enable row level security;
alter table public.template_fields enable row level security;
alter table public.generated_reports enable row level security;
alter table public.audit_logs enable row level security;

-- profiles: everyone reads their own row; Administrators read and write all rows. No deletes.
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy profiles_insert on public.profiles for insert to authenticated
  with check (public.is_admin());
create policy profiles_update on public.profiles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Reference data: every active user reads; Administrators write. Codes are never deleted (trigger).
create policy categories_select on public.categories for select to authenticated using (public.app_role() is not null);
create policy categories_insert on public.categories for insert to authenticated with check (public.is_admin());
create policy categories_update on public.categories for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy purposes_select on public.purposes for select to authenticated using (public.app_role() is not null);
create policy purposes_insert on public.purposes for insert to authenticated with check (public.is_admin());
create policy purposes_update on public.purposes for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy required_field_rules_select on public.required_field_rules for select to authenticated using (public.app_role() is not null);
create policy required_field_rules_write on public.required_field_rules for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy classification_rules_select on public.classification_rules for select to authenticated using (public.app_role() is not null);
create policy classification_rules_insert on public.classification_rules for insert to authenticated with check (public.is_admin());
create policy classification_rules_update on public.classification_rules for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- sequence_counters: written only by generate_document_code (security definer).
create policy sequence_counters_select on public.sequence_counters for select to authenticated using (public.is_admin());

-- Drive connection: staff read it (sync status); only Administrators change it.
create policy drive_config_select on public.drive_config for select to authenticated using (public.is_staff_or_admin());
create policy drive_config_update on public.drive_config for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy sync_runs_select on public.sync_runs for select to authenticated using (public.app_role() is not null);
create policy drive_folders_select on public.drive_folders for select to authenticated using (public.is_staff_or_admin());

-- Files and documents: every active user reads (search, preview). Edits go through the API with
-- these policies; code changes are further limited by triggers and the code RPCs.
create policy drive_files_select on public.drive_files for select to authenticated using (public.app_role() is not null);
create policy documents_select on public.documents for select to authenticated using (public.app_role() is not null);
create policy documents_update on public.documents for update to authenticated
  using (public.is_staff_or_admin()) with check (public.is_staff_or_admin());

create policy ocr_results_select on public.ocr_results for select to authenticated using (public.is_staff_or_admin());

-- Reports: staff read templates and work with reports; Administrators manage templates.
create policy report_templates_select on public.report_templates for select to authenticated using (public.is_staff_or_admin());
create policy report_templates_insert on public.report_templates for insert to authenticated with check (public.is_admin());
create policy report_templates_update on public.report_templates for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy template_fields_select on public.template_fields for select to authenticated using (public.is_staff_or_admin());
create policy template_fields_write on public.template_fields for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy generated_reports_select on public.generated_reports for select to authenticated using (public.is_staff_or_admin());
create policy generated_reports_insert on public.generated_reports for insert to authenticated
  with check (public.is_staff_or_admin() and generated_by = auth.uid());
create policy generated_reports_update on public.generated_reports for update to authenticated
  using (public.is_staff_or_admin() and generated_by = auth.uid())
  with check (public.is_staff_or_admin() and generated_by = auth.uid());
create policy generated_reports_delete_draft on public.generated_reports for delete to authenticated
  using (public.is_staff_or_admin() and generated_by = auth.uid() and status = 'draft');

-- Audit log: Administrators read. Rows are written by triggers and the server (service role) only.
create policy audit_logs_select on public.audit_logs for select to authenticated using (public.is_admin());

-- The anon role never needs table access.
revoke all on all tables in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;

-- UC-4.1: saves a report template and its placeholder fields in one transaction.
-- Runs as the caller (security invoker), so RLS limits it to Administrators.
create function public.save_report_template(p_id uuid, p_template jsonb, p_fields jsonb)
returns public.report_templates
language plpgsql set search_path = '' as $$
declare
  t public.report_templates;
begin
  if p_id is null then
    insert into public.report_templates (name, report_type, google_doc_id, output_folder_id, category_code, purpose_code, is_active, created_by)
    values (p_template ->> 'name', p_template ->> 'report_type', p_template ->> 'google_doc_id', p_template ->> 'output_folder_id',
            p_template ->> 'category_code', nullif(p_template ->> 'purpose_code', ''), coalesce((p_template ->> 'is_active')::boolean, true), auth.uid())
    returning * into t;
  else
    update public.report_templates set
      name = p_template ->> 'name', report_type = p_template ->> 'report_type', google_doc_id = p_template ->> 'google_doc_id',
      output_folder_id = p_template ->> 'output_folder_id', category_code = p_template ->> 'category_code',
      purpose_code = nullif(p_template ->> 'purpose_code', ''), is_active = coalesce((p_template ->> 'is_active')::boolean, is_active)
    where id = p_id
    returning * into t;
    if not found then
      raise exception 'Template not found, or you are not allowed to change it.' using errcode = 'P0002';
    end if;
    delete from public.template_fields where template_id = p_id;
  end if;

  insert into public.template_fields (template_id, placeholder, label, source, source_key, data_type, is_required, sort_order)
  select t.id, f.placeholder, f.label, f.source::public.field_source, nullif(f.source_key, ''), f.data_type, f.is_required, e.ord::integer
  from jsonb_array_elements(p_fields) with ordinality as e(value, ord),
       jsonb_to_record(e.value) as f(placeholder text, label text, source text, source_key text, data_type text, is_required boolean);
  return t;
end $$;

revoke execute on function public.save_report_template(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.save_report_template(uuid, jsonb, jsonb) to authenticated, service_role;

-- Scheduler (UC-2.1): pg_cron ticks every 5 minutes and calls the sync-drive Edge Function when
-- a run is due under drive_config.poll_interval_minutes. One job serves any interval (5..1440),
-- so changing the interval needs no rescheduling. URL and invoke key are kept in Vault and set
-- once with set_sync_invoke_secrets() (see README).

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Due when connected and no run has started within the interval (30 s slack for tick jitter).
create function public.sync_due() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.drive_config c
    where c.id = 1 and c.status = 'connected' and c.root_id is not null
      and not exists (
        select 1 from public.sync_runs r
        where r.started_at > now() - make_interval(mins => c.poll_interval_minutes) + interval '30 seconds'
      )
  )
$$;

create function public.set_sync_invoke_secrets(p_url text, p_key text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  select id into v_id from vault.secrets where name = 'sync_function_url';
  if v_id is null then perform vault.create_secret(p_url, 'sync_function_url'); else perform vault.update_secret(v_id, p_url); end if;
  select id into v_id from vault.secrets where name = 'sync_invoke_key';
  if v_id is null then perform vault.create_secret(p_key, 'sync_invoke_key'); else perform vault.update_secret(v_id, p_key); end if;
end $$;

-- Returns the pg_net request id, or null when no run is due or the secrets are not set.
create function public.invoke_scheduled_sync() returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_url text := (select decrypted_secret from vault.decrypted_secrets where name = 'sync_function_url');
  v_key text := (select decrypted_secret from vault.decrypted_secrets where name = 'sync_invoke_key');
begin
  if v_url is null or v_key is null or not public.sync_due() then
    return null;
  end if;
  return net.http_post(
    url := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key),
    body := '{"trigger":"scheduled"}'::jsonb,
    timeout_milliseconds := 10000
  );
end $$;

revoke execute on function public.sync_due(), public.set_sync_invoke_secrets(text, text), public.invoke_scheduled_sync()
from public, anon, authenticated;
grant execute on function public.sync_due(), public.set_sync_invoke_secrets(text, text), public.invoke_scheduled_sync() to service_role;

select cron.schedule('sync-drive', '*/5 * * * *', 'select public.invoke_scheduled_sync()');

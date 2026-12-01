-- Automatic scheduled publishing: every 5 minutes, calls the
-- publish-scheduled Edge Function, which flips any post whose scheduled
-- time has arrived to status='published' and triggers a site rebuild.
--
-- Requires a 'service_role_key' secret in Vault first (run once, separately,
-- NOT as a tracked migration since it holds a real secret value):
--   select vault.create_secret('<your service_role key>', 'service_role_key', 'Used by pg_cron to call Edge Functions internally');
-- Find the key at Supabase Dashboard -> Settings -> API -> service_role.
create extension if not exists pg_cron with schema extensions;
create extension if not exists pg_net with schema extensions;

do $$
begin
  perform cron.unschedule('publish-scheduled-posts');
exception when others then
  null;
end $$;

select cron.schedule(
  'publish-scheduled-posts',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := 'https://ttcbkbtixtcblbidnfjh.supabase.co/functions/v1/publish-scheduled',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')
    )
  );
  $$
);

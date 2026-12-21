-- Optional. Run after deploying monitor-services and creating the Vault secrets below.
-- Vault names: nexora_project_url, nexora_publishable_key, nexora_monitor_token.
-- The monitor token must match the Edge Function secret MONITOR_TOKEN.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
select cron.schedule(
  'nexora-service-monitor',
  '30 seconds',
  $job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name='nexora_project_url') || '/functions/v1/monitor-services',
    headers := jsonb_build_object(
      'Content-Type','application/json',
      'apikey',(select decrypted_secret from vault.decrypted_secrets where name='nexora_publishable_key'),
      'x-monitor-token',(select decrypted_secret from vault.decrypted_secrets where name='nexora_monitor_token')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 15000
  );
  $job$
);

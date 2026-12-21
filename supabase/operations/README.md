# Continuous service monitoring

## Secrets and functions

The names `system-status`, `monitor-services` and `create-tip` are Edge Functions. Creating secrets with those names does not deploy code. Deploy the functions from `supabase/functions` to the same project used by the website.

From the repository root, with the Supabase CLI installed, run `supabase login`, `supabase link --project-ref YOUR_PROJECT_REF`, then `supabase functions deploy --use-api`. Check `supabase functions list` afterward. The function settings in `supabase/config.toml` are important for the signed Stripe webhook and token-protected monitor.

Custom Edge Function secrets include `SITE_URL`, `MONITOR_TOKEN`, `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`. Set `LICENSE_HEALTH_URL` only if you operate a licence health endpoint. Supabase injects its own project keys. Configure the monitor token and project URL in Vault separately for the scheduled job.

The generated local `.env.monitor.local` contains the monitor token when provisioned from this workspace. Keep it private and use the same value for `nexora_monitor_token` in Vault. The `edge-secrets.template` file contains placeholders for the remaining values. Copy it to a gitignored `.env.edge.local` and fill it privately if using the CLI.

The status page refreshes every 30 seconds. For history when nobody is viewing the page, schedule the monitor.

1. Apply `supabase/sql-editor.sql` or migration 006 after migrations 001–005.
2. Deploy `public-status`, `system-status`, `monitor-services` and the updated `create-tip` Edge Functions. The public status function returns service states and timestamps only. The monitor requires its own secret header.
3. Generate a long random token and set it as the Edge Function secret `MONITOR_TOKEN`. Set `SITE_URL` to the exact storefront origin and `STRIPE_SECRET_KEY` to a Stripe key with balance-read permission.
4. In Supabase Vault, create `nexora_project_url` (the project URL without a trailing slash), `nexora_publishable_key` (the project publishable key), and `nexora_monitor_token` (the same value as `MONITOR_TOKEN`).
5. Run `schedule-monitor.sql` in the SQL Editor. Check the Cron job runs and the `service_checks` table for new rows.
6. Run the Discord bot with `ENABLE_DELIVERY_WORKER=true` to populate the delivery heartbeat. Set `LICENSE_HEALTH_URL` to your licence service's HTTPS health endpoint if one exists.

The monitor checks Supabase storage and Auth, Stripe API connectivity, the Discord bot heartbeat, support invite availability, and the optional licence endpoint. Stripe API connectivity does not prove a checkout will succeed. Missing licence or bot configuration can produce Unknown.

The website and Discord bot read the same `public-status` snapshot. Both mark checks older than 90 seconds unknown. The monitor also checks the storefront using `SITE_URL`. Deploy the updated `monitor-services` function after changing its shared monitoring module.

For independent outage alerts, configure an external HTTP monitor for your public storefront and any public health endpoints. A scheduler inside Supabase cannot report an outage when Supabase itself is unavailable. Keep monitor tokens in Vault and never place them in Vite variables.

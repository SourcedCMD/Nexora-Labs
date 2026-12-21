# Admin dashboard

The current SQL bundle also includes migration 010 for the support workspace, ticket categories and read receipts. On an existing installation with migrations 001–009 applied, run `supabase/migrations/010_support_workspace.sql` once before publishing the updated website and restarting the bot.

The dashboard includes an overview, traffic charts, account management, orders, licenses, discounts and support. Product creation and editing are intentionally outside the dashboard.

## Deploy

Back up the database. On an existing installation that already has migrations 001–007, run `supabase/migrations/008_admin_insights.sql` and `009_remove_redelivery.sql` in SQL Editor, in that order. The consolidated `supabase/sql-editor.sql` also includes both changes for installations using the supplied schema.

Deploy the updated `store-admin` Edge Function, publish the updated website, and restart the Discord bot to unregister the retired `/redeliver` command.

```sh
supabase functions deploy store-admin
```

Staff access continues to use `public.staff_users`. Account mutations are verified by the Edge Function. The display name is a storefront override and does not change the user's Discord profile. Staff accounts cannot be suspended through this screen. Supabase Auth suspension blocks new sign-ins and refreshes. Existing access tokens can remain valid until expiry.

## Metrics

The website records page categories and random per-tab session IDs in Supabase. Analytics start when the updated site and migration are live. Browser tracking is skipped when Do Not Track is enabled or secure storage is unavailable. Sessions are browser tabs, not unique people. Page views can be affected by bots and repeated visits. Staff pages are excluded. Account activity reflects the last recorded page view and is considered active for five minutes.

Revenue and paid-order counts use order creation dates in the selected UTC period. Revenue excludes tips and includes only paid or delivered orders. The account total counts Discord-linked users. Review privacy disclosures and applicable consent requirements before enabling analytics. Set a retention schedule for `store_visits` appropriate to your business.

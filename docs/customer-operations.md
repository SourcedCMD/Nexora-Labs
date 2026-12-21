# Customer operations and deployment

## Database and functions

Back up the database first. For a project using the supplied schema, run the complete [SQL Editor script](../supabase/sql-editor.sql) in Supabase SQL Editor. It includes migration 007. The script is intended for fresh installations and repeat application to this schema. Review it before running against a customized database.

Deploy the following Edge Functions after applying the SQL.

```sh
supabase functions deploy store-admin
supabase functions deploy validate-license
supabase functions deploy create-checkout
supabase functions deploy stripe-webhook
```

The webhook and license validation endpoints have JWT verification disabled in `supabase/config.toml`. The webhook verifies the Stripe signature. License validation accepts a high-entropy bearer license and product slug. Apply rate limiting at the edge for public production deployments.

In Stripe, enable `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed` and `checkout.session.expired` on the existing webhook. Keep `SITE_URL`, `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` in Supabase Edge Function secrets. Use matching test or live credentials.

## Staff access

Have the staff member sign in with Discord on the website. Find their UUID in Supabase Authentication → Users, then run this once in SQL Editor, replacing the placeholder with their UUID.

```sql
insert into public.staff_users(user_id)
values ('REPLACE_WITH_AUTH_USER_UUID'::uuid)
on conflict do nothing;
```

Staff see Admin dashboard in the account menu. The dashboard manages products, private delivery instructions, orders, general discounts, licenses and support tickets. Removing the UUID from `staff_users` removes access. Staff membership is never writable from the browser.

## Tickets and licenses

- Customers open and reply to tickets from Support, licenses & rewards or with `/ticket`, `/tickets`, `/ticket-read` and `/ticket-reply`. Staff registered in `staff_users` can view the inbox and reply through either interface. Staff can close tickets on the website.
- Initial paid-order delivery continues through the bot delivery worker.
- Staff issue a license against a paid order in Admin → Licenses. The key is shown once and must be delivered privately by staff. Store only the key hash. Customers can view license status and use `/license` to check their own key.
- Product developers must integrate license checks to enforce licenses in their product. POST JSON `{"key":"NXL-...","product":"product-slug"}` to `https://YOUR_PROJECT.supabase.co/functions/v1/validate-license`. A valid response includes `valid` and `expires_at`. This endpoint validates a bearer key for the specified product. Never put a Supabase service key in a customer product.

## Rewards

Customers earn 5 points per dollar actually paid, rounded down. In the cart, 100 points redeem for $1, in blocks of 100, up to half the discounted subtotal. Points are reserved atomically at checkout and consumed after verified payment. Expired or failed sessions release reservations through the webhook. Stripe's minimum charge is enforced. Lifetime tier progress uses earned points.

If a checkout request fails after the order is created or a webhook is missed, a reservation can remain pending. Reconcile the order with Stripe before marking it failed; never release a reservation while its session can still be paid. Monitor pending orders and webhook failures.

## GitHub and free hosting

1. Create a private GitHub repository and commit the source after checking `.gitignore`. Do not commit `.env.local`, `.env.stripe.local`, bot environment files, tokens or service keys. The example files contain placeholders.
2. In Cloudflare Workers & Pages, connect the `nexoralabs` Worker to the repository. The included `wrangler.jsonc` serves the Vite build with SPA fallback. Set build command `npm run build` and deploy command `npx wrangler deploy`. Do not add a catch-all `_redirects` file. Cloudflare handles SPA fallback through the Wrangler configuration.
3. Set build variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to the project's public URL and publishable/anon key. Never add server secrets to Vite variables.
4. Start with the free `workers.dev` address. To use `nexoralabs.dev`, register the domain if available, add it to Cloudflare DNS and attach it as a Worker custom domain. Registration and renewals cost money. The .dev extension requires HTTPS.
5. Set Supabase `SITE_URL` to the exact deployed HTTPS origin, add the site URL and redirect URL to Supabase Auth URL configuration, and configure Discord OAuth's callback in the Discord developer portal. Update the bot's `WEBSITE_URL` too.
6. Keep the Discord bot on its existing supervised Node.js hosting panel. Configure its environment there and start `node src/index.mjs` from the `bot` directory. Cloudflare static hosting does not run this persistent bot process.

Cloudflare static asset requests are free under its current offering. Check current limits for builds and Worker invocations. Supabase has separate quotas and Stripe charges payment processing fees. Domain availability has not been checked.

## Before launch

Rotate any credentials previously placed in example files or shared publicly, including the Discord bot token and Supabase service role key. Update dependent services after rotation. Test staff access, ticket ownership, license revocation, point redemption and expired sessions using test-mode Stripe. Review legal policies and data retention for your business.

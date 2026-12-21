# Nexora Labs

See [Customer operations and deployment](docs/customer-operations.md) for the current admin dashboard, tickets, licenses, redelivery, rewards, Supabase deployment and Cloudflare hosting setup.

## Current setup

For the complete database setup, open `supabase/sql-editor.sql` in the Supabase SQL Editor. It supports a fresh project or the supplied migration schema. Back up production data first. The standalone hosting-panel bot is documented in `bot/README.md`.

The profile dashboard and dedicated tip jar use migration 006. Redeploy `create-tip` after applying it. Continuous status monitoring is described in `supabase/operations/README.md`.

A responsive digital storefront built with React, TypeScript, Vite and Motion. The blue orbital artwork and monogram are original SVGs in `public/`. Replace them with your final brand assets as needed.

## Local development

Install Node.js 20.19+ or 22.12+ and run `npm install`, then copy `.env.example` to `.env.local`. Set the Supabase project URL and publishable (or legacy anon) key. Run `npm run dev`. Run `npm run build` to type-check and build the production site.

Without configuration, the access screen remains locked and the Discord button explains the missing setup. There is no demo login bypass.

## Supabase and Discord

1. Create a Supabase project and apply `supabase/migrations/001_store.sql` using the SQL editor or migration tooling.
2. Create a Discord application in the Developer Portal. Enable Discord in Supabase Authentication providers and enter its OAuth client ID and secret. Add the Supabase callback URL shown in the dashboard to the Discord application's redirect list. Disable other authentication providers and email/phone sign-in.
3. Set the Supabase Site URL to your production origin and allowlist the exact production and local redirect URLs, such as `http://localhost:5173/`. The app uses Supabase OAuth with PKCE.
4. The Discord bot is a separate delivery worker. Invite it to a server shared with customers if needed for DMs. Discord users may block DMs, so monitor failed delivery jobs and provide support.

## Product setup

The migration seeds one clearly marked sample, **Nexora Starter Kit**, at an illustrative $19. It cannot be purchased. Replace the name, description, details, features, category, slug and price in `public.products`. Set `is_demo=false` only when the real item is ready. Add its delivery instructions or licence text to `public.product_delivery` using the product UUID. Never place secrets in the public catalog. Set `active=true` to publish. Add more products using the same tables. The catalog reads from Supabase on sign-in.

## Stripe

1. Install the Supabase CLI and link the project. Deploy `create-checkout` and `stripe-webhook` from `supabase/functions`. The webhook has JWT verification disabled in `config.toml` and verifies Stripe signatures itself.
2. Set Edge Function secrets `SITE_URL` (exact site origin, no trailing slash), `STRIPE_SECRET_KEY`, and `STRIPE_WEBHOOK_SECRET`. Supabase supplies its URL and service role key to functions. Never expose service keys, bot tokens or Stripe secrets in Vite variables.
3. In Stripe, register the deployed webhook URL `https://YOUR_PROJECT.supabase.co/functions/v1/stripe-webhook` for `checkout.session.completed` and `checkout.session.async_payment_succeeded`. Set the signing secret from that endpoint. Use matching test keys and test webhooks before switching to live mode.
4. Checkout calculates prices from the database, creates a pending order and redirects to Stripe. A verified webhook confirms the amount and queues delivery. Taxes, legal disclosures, disputes and fraud operations need configuration for your business before launch.

## Delivery worker

Copy `bot/.env.example` to a private file outside version control, populate it on a trusted server, and run `node --env-file=PATH_TO_PRIVATE_ENV bot/src/workers/delivery.mjs`. Keep the process supervised. It claims queued jobs and retries failures up to eight times. Inspect `delivery_jobs` for failed jobs and resolve blocked DMs manually. A crash during a send can produce duplicate messages on retry. Restrict access to the service role key and rotate it if exposed.

## Hosting

Cloudflare Workers static assets are the recommended free hosting option for this setup. Connect your Git repository and follow the current operations guide. The included `wrangler.jsonc` configures client-side routes and the `dist` directory. Add your domain as a Worker custom domain. Domain registration and renewals cost money independently of hosting. Availability of `nexoralabs.dev` has not been checked. Supabase and Stripe have separate usage limits and fees.

## Policies and launch checklist

The included terms, privacy and refund pages are starter templates. Review them for your business identity, actual support contact, jurisdiction, data retention, digital delivery and applicable consumer rights before launch. Add a real support channel and contact details. A blanket no-refund rule cannot override mandatory rights. Obtain qualified legal advice where needed.

Test Discord login, route protection, checkout using Stripe test mode, webhook replay, delivery, blocked DMs, order history and mobile layouts before taking payments. Configure monitoring, backups and tax handling for your jurisdiction.

## Store features

Apply `supabase/migrations/002_store_features.sql` after the initial migration, then redeploy the `create-checkout` Edge Function. Existing orders do not receive retroactive points.

- Favorites and followed products are stored per Discord account.
- Set `products.preview_video_url` to an HTTPS URL for a directly playable video file such as MP4. YouTube page URLs require a separate embed integration.
- Create discounts in `discount_codes` using uppercase codes, a percentage from 1 to 90, and an optional expiration. Checkout validates codes and calculates prices server-side. Codes currently have no redemption limits.
- Paid orders earn five points per dollar, rounded down. The account displays the balance. Customers can redeem 100 points for $1 in the cart, up to half the discounted subtotal. See the current operations guide for deployment.
- Following a product creates an account notification when its name, description, details, features or video changes. The account checks for updates every 30 seconds.
- The home page rotates recent paid product names without customer identifiers. The activity expires from the visible feed after 24 hours. Review this disclosure with your privacy policy before launch.
- The introductory tour is dismissed per account in the current browser.

Example SQL for a discount

```sql
insert into public.discount_codes(code, percent, expires_at)
values ('WELCOME10', 10, now() + interval '30 days');
```

Test payment, discount, notification and points flows in Stripe test mode after deploying the migration and function.

## Tip jar and live status

Apply `supabase/migrations/003_tips_status.sql` after the earlier migrations. Deploy `create-tip`, `system-status`, and the updated `stripe-webhook` function. Keep the existing Stripe webhook events enabled. The tip jar uses the same Stripe secrets and `SITE_URL` as product checkout. Tips are one-time USD payments, with amounts between $1 and $1,000.

Restart the delivery worker to enable its 30-second Discord heartbeat. Set the optional Edge Function secret `LICENSE_HEALTH_URL` to a trusted HTTPS health endpoint if you operate a licence service. Without it, licensing is shown as unknown.

The status page checks every 30 seconds while open. It measures the browser connection, catalog database, current authentication, Stripe API, delivery heartbeat, Discord invite and optional licence endpoint. Recorded checks are stored when the status function runs. A separate scheduled monitor is needed for continuous history when nobody visits the page. Historical bars are grey until checks have been recorded. Stripe connectivity alone does not guarantee a successful payment.

Verify tips with Stripe test mode and confirm the webhook updates `tips` to paid before accepting live payments.

## Discord slash-command bot

The Node.js bot in `bot/src/index.mjs` registers guild commands on startup.

1. Apply `supabase/migrations/004_personal_discounts.sql` and redeploy `create-checkout`.
2. Create or reuse your Discord application and bot. Invite it to your server with the `bot` and `applications.commands` scopes. Copy the server ID using Discord Developer Mode.
3. Copy `bot/.env.example` to a private environment file and fill in the bot token, server ID, Supabase URL, service role key and website URL. Keep the service role key and token on a trusted server.
4. Run `node --env-file=PATH_TO_PRIVATE_ENV bot/src/index.mjs`. Keep the process supervised.

Commands

- `/website` links to the storefront.
- `/discount user:@member percent:10%` creates a personal code. Select 5%, 10% or 15%. The command requires Manage Server permission. The bot tries to DM the recipient and shows the code privately to the issuing staff member.

Codes use the format `NEXORA-XXXXXX`, are stored in Supabase and only work for the selected Discord account. They remain reusable until deactivated in `discount_codes`. The checkout function enforces the recipient restriction.
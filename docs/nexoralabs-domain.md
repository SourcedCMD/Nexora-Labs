# Nexora Labs domain setup

Supabase hosts the database, authentication and Edge Functions. Its custom-domain add-on serves project APIs on a subdomain such as `api.nexoralabs.dev`. It requires a paid plan and costs approximately $10/month in addition to the plan. It does not host the Vite storefront.

For a free static storefront, use Cloudflare Workers static assets with the existing `wrangler.jsonc`. Keep Supabase on the existing `*.supabase.co` endpoint and the Discord bot on its hosting panel.

## Website

1. Register `nexoralabs.dev` with a registrar if it is available, or use the domain if you already own it. Registration and renewal cost money. The .dev extension requires HTTPS.
2. Add the domain to Cloudflare DNS. If using an external registrar, follow Cloudflare's nameserver instructions.
3. Connect the website repository to a Cloudflare Worker. Set the build command to `npm run build` and deploy command to `npx wrangler deploy`. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as build variables using the existing public project values.
4. Attach `nexoralabs.dev` under the Worker’s Settings → Domains & Routes → Custom Domain. Confirm HTTPS works.

## Supabase and Discord

After the site resolves, set the Supabase Auth Site URL to `https://nexoralabs.dev` and allow `https://nexoralabs.dev/` as a redirect URL. Retain any development URLs you use. Keep the Discord OAuth callback pointed to your existing Supabase Auth callback.

Set the Supabase Edge Function secret `SITE_URL` to `https://nexoralabs.dev`. Set `WEBSITE_URL` in the bot's private hosting environment to the same value and restart it. Test Discord sign-in and Stripe test checkout.

The local Supabase configuration and local bot environment use this intended domain. Hosted settings remain unchanged until you configure them.

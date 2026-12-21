# Nexora Labs Discord bot

Upload the contents of this directory to your Node.js hosting panel. The bot runs independently of the website.

## Layout

- `src/index.mjs` starts Discord and routes slash commands.
- `src/commands/` contains command definitions and handlers.
- `src/services/` contains Supabase, discount and formatting helpers.
- `src/workers/delivery.mjs` handles Discord delivery and its health heartbeat.
- `src/config.mjs` validates environment settings.

## Hosting panel

1. Select Node.js 22 or newer. Install dependencies with `npm ci`. Set the startup command to `npm start` or `node src/index.mjs`.
2. Set the variables from `.env.example` in the panel's environment settings. Alternatively, create a private `.env` beside `package.json` using the example as a template. The bot loads it automatically. Panel variables take precedence, including empty values, so remove empty overrides. Keep the file private and out of Git.
3. Invite the Discord bot with `bot` and `applications.commands` scopes. Grant it permission to view and send messages in announcement channels and embed links. Use your server ID for `DISCORD_GUILD_ID`.
4. Apply `supabase/sql-editor.sql` from the website repository, and deploy the website's updated Edge Functions. Set `WEBSITE_URL` to your actual HTTPS storefront.
5. Set `ENABLE_DELIVERY_WORKER=true` if this process should also deliver purchases. Leave it false when another delivery worker already runs. Enable automatic restart in the panel.

The bot registers commands in the configured server when it starts. It needs access to Discord and Supabase. The service role key is privileged and must remain on the server.

## Commands

All commands return a public embed. `/website`, `/products`, `/status` and `/support` show their results in the channel. Account, ticket, license and discount details are sent in an additional private embed to the caller. Avoid entering secrets in shared channels. Staff announcement posts are public.

Staff commands require Manage Server permission. `/discount` issues a personal 5%, 10% or 15% code and attempts a DM. `/revoke` disables a code. `/discounts` lists recent codes. `/announce` posts an embed to the channel where it is invoked.

`/redeem` checks a code for the caller. Customers apply it at website checkout. Codes remain reusable until disabled or expired.

## Licenses and status

Provision licenses in the `licenses` table with a SHA-256 hex hash of the exact key, the owner's Discord ID, a product UUID and an optional expiration. The bot checks ownership and expiration. Keep raw keys private.

`/status` uses the same public health snapshot as the website. Its message refreshes every 30 seconds for 10 minutes while the bot is running. Results older than 90 seconds appear as unknown. Configure the scheduled monitor described in `supabase/operations/README.md` for continuous checks. The message stops updating when the bot restarts or the refresh window ends. Run `/status` again to start a new window.

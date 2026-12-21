-- Null recipients remain general store discounts created by administrators.
alter table public.discount_codes add column recipient_discord_id text
  check (recipient_discord_id is null or recipient_discord_id ~ '^[0-9]{17,20}$');
alter table public.discount_codes add column issued_by_discord_id text
  check (issued_by_discord_id is null or issued_by_discord_id ~ '^[0-9]{17,20}$');

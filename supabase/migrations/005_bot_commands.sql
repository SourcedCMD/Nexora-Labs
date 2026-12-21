alter table public.discount_codes add column if not exists created_at timestamptz not null default now();
create table public.licenses (
 id uuid primary key default gen_random_uuid(),
 key_hash text not null unique check(key_hash ~ '^[a-f0-9]{64}$'),
 owner_discord_id text not null check(owner_discord_id ~ '^[0-9]{17,20}$'),
 product_id uuid not null references public.products(id),
 active boolean not null default true,
 expires_at timestamptz,
 created_at timestamptz not null default now()
);
alter table public.licenses enable row level security;
revoke all on public.licenses from anon, authenticated;
grant all on public.licenses to service_role;

-- Only the trusted bot may resolve a Discord identity to a Supabase user.
create or replace function public.bot_discord_account(p_discord_id text)
returns table(user_id uuid, created_at timestamptz)
language sql stable security definer set search_path=public as $$
 select u.id, u.created_at from auth.identities i join auth.users u on u.id=i.user_id
 where i.provider='discord' and (i.provider_id=p_discord_id or i.identity_data->>'sub'=p_discord_id)
 limit 1;
$$;
revoke all on function public.bot_discord_account(text) from public, anon, authenticated;
grant execute on function public.bot_discord_account(text) to service_role;
create or replace function public.bot_points_balance(p_user_id uuid)
returns bigint language sql stable security definer set search_path=public as $$
 select coalesce(sum(points),0)::bigint from public.points_ledger where user_id=p_user_id;
$$;
revoke all on function public.bot_points_balance(uuid) from public, anon, authenticated;
grant execute on function public.bot_points_balance(uuid) to service_role;

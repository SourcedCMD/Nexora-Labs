create table public.tips (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id),
 amount_cents integer not null check(amount_cents between 100 and 100000),
 stripe_session_id text unique, status text not null default 'pending' check(status in ('pending','paid')),
 created_at timestamptz not null default now()
);
create table public.service_heartbeats (
 service text primary key, checked_at timestamptz not null default now(), healthy boolean not null
);
create table public.service_checks (
 service text not null, bucket timestamptz not null, state text not null check(state in ('operational','degraded','unknown')),
 checked_at timestamptz not null default now(), primary key(service,bucket)
);
alter table public.tips enable row level security;
alter table public.service_heartbeats enable row level security;
alter table public.service_checks enable row level security;
revoke all on public.tips, public.service_heartbeats, public.service_checks from anon, authenticated;
grant all on public.tips, public.service_heartbeats, public.service_checks to service_role;
grant select on public.tips, public.service_checks to authenticated;
create policy own_tips on public.tips for select to authenticated using (user_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'provider')='discord');
create policy read_checks on public.service_checks for select to authenticated using ((select auth.jwt()->'app_metadata'->>'provider')='discord');
create or replace function public.daily_service_history()
returns table(service text, day date, total bigint, operational bigint)
language sql stable security invoker set search_path=public as $$
 select c.service, (c.bucket at time zone 'UTC')::date, count(*), count(*) filter(where c.state='operational')
 from public.service_checks c where c.bucket>=now()-interval '90 days'
 group by c.service, (c.bucket at time zone 'UTC')::date
 order by 2 desc;
$$;
revoke all on function public.daily_service_history() from public, anon;
grant execute on function public.daily_service_history() to authenticated, service_role;

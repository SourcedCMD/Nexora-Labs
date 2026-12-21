-- First-party aggregate traffic. Session identifiers are random per browser tab.
create table public.store_visits (
 id bigint generated always as identity primary key,
 session_id uuid not null, path text not null,
 created_at timestamptz not null default now()
);
create index store_visits_created_idx on public.store_visits(created_at);
create table public.account_profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 display_name text check(char_length(display_name) between 1 and 64),
 last_seen_at timestamptz, updated_at timestamptz not null default now()
);
create table public.admin_audit (
 id bigint generated always as identity primary key,
 actor_id uuid not null references auth.users(id), target_id uuid not null references auth.users(id),
 action text not null, created_at timestamptz not null default now()
);
alter table public.store_visits enable row level security;
alter table public.account_profiles enable row level security;
alter table public.admin_audit enable row level security;
revoke all on public.store_visits,public.account_profiles,public.admin_audit from anon,authenticated;
grant all on public.store_visits,public.account_profiles,public.admin_audit to service_role;
grant usage,select on sequence public.store_visits_id_seq,public.admin_audit_id_seq to service_role;
grant select on public.account_profiles to authenticated;
create policy own_account_profile on public.account_profiles for select to authenticated
 using(user_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'provider')='discord');

create or replace function public.record_store_visit(p_session uuid,p_path text) returns void
language plpgsql security definer set search_path=public as $$
begin
 if p_session is null or p_path is null or p_path not in
 ('/','/products','/products/:product','/reviews','/status','/blog','/blog/:post','/account','/orders','/wishlist','/tip-jar','/customer-tools','/legal') then return; end if;
 insert into public.store_visits(session_id,path) values(p_session,p_path);
 if auth.uid() is not null and coalesce(auth.jwt()->'app_metadata'->>'provider','')='discord' then
  insert into public.account_profiles(user_id,last_seen_at) values(auth.uid(),now())
  on conflict(user_id) do update set last_seen_at=excluded.last_seen_at
  where public.account_profiles.last_seen_at is null or public.account_profiles.last_seen_at<now()-interval '1 minute';
 end if;
end $$;
revoke all on function public.record_store_visit(uuid,text) from public;
grant execute on function public.record_store_visit(uuid,text) to anon,authenticated;

create or replace function public.admin_store_insights(p_days integer default 30) returns jsonb
language plpgsql stable security definer set search_path=public as $$
declare d integer:=greatest(1,least(coalesce(p_days,30),90)); start_at timestamptz; result jsonb;
begin
 if not public.is_store_staff() then raise exception 'Staff access required'; end if;
 start_at:=((now() at time zone 'UTC')::date-(d-1))::timestamp at time zone 'UTC';
 select jsonb_build_object(
  'views',(select count(*) from public.store_visits where created_at>=start_at),
  'sessions',(select count(distinct session_id) from public.store_visits where created_at>=start_at),
  'revenue',(select coalesce(sum(total_cents),0) from public.orders where created_at>=start_at and status in ('paid','delivered')),
  'orders',(select count(*) from public.orders where created_at>=start_at and status in ('paid','delivered')),
  'accounts',(select count(*) from auth.users u where exists(select 1 from auth.identities i where i.user_id=u.id and i.provider='discord')),
  'online',(select count(*) from public.account_profiles where last_seen_at>now()-interval '5 minutes'),
  'open_tickets',(select count(*) from public.support_tickets where status='open'),
  'series',coalesce((select jsonb_agg(to_jsonb(x) order by x.day) from (
   select g.day::date as day, count(v.id) as views
   from generate_series(start_at at time zone 'UTC',(now() at time zone 'UTC')::date::timestamp,interval '1 day') g(day)
   left join public.store_visits v on (v.created_at at time zone 'UTC')::date=g.day::date
   group by g.day
  ) x),'[]'::jsonb),
  'pages',coalesce((select jsonb_agg(to_jsonb(x) order by x.views desc) from (
   select path,count(*) as views from public.store_visits where created_at>=start_at group by path order by count(*) desc limit 8
  ) x),'[]'::jsonb)
 ) into result;
 return result;
end $$;
revoke all on function public.admin_store_insights(integer) from public,anon;
grant execute on function public.admin_store_insights(integer) to authenticated;

create or replace function public.admin_store_accounts(p_search text default '',p_offset integer default 0)
returns table(id uuid,display_name text,discord_id text,created_at timestamptz,last_sign_in_at timestamptz,
 last_seen_at timestamptz,suspended boolean)
language plpgsql stable security definer set search_path=public as $$
begin
 if not public.is_store_staff() then raise exception 'Staff access required'; end if;
 return query
 select u.id,coalesce(p.display_name,u.raw_user_meta_data->>'full_name',u.raw_user_meta_data->>'name','Discord member'),
 i.provider_id::text,u.created_at,u.last_sign_in_at,p.last_seen_at,coalesce(u.banned_until>now(),false)
 from auth.users u join auth.identities i on i.user_id=u.id and i.provider='discord'
 left join public.account_profiles p on p.user_id=u.id
 where strpos(lower(coalesce(p.display_name,u.raw_user_meta_data->>'full_name',u.raw_user_meta_data->>'name','')),lower(left(coalesce(p_search,''),100)))>0
    or strpos(i.provider_id::text,lower(left(coalesce(p_search,''),100)))>0
 order by u.created_at desc,u.id limit 50 offset greatest(coalesce(p_offset,0),0);
end $$;
revoke all on function public.admin_store_accounts(text,integer) from public,anon;
grant execute on function public.admin_store_accounts(text,integer) to authenticated;

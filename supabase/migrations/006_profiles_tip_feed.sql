alter table public.tips add column if not exists publish boolean not null default false;
alter table public.tips add column if not exists public_name text check(char_length(public_name)<=32);
alter table public.tips add column if not exists public_message text check(char_length(public_message)<=240);
create or replace function public.tip_jar_feed()
returns jsonb language plpgsql stable security definer set search_path=public as $$
begin
 if (auth.jwt()->'app_metadata'->>'provider') is distinct from 'discord' then raise exception 'Discord sign-in required'; end if;
 return jsonb_build_object(
  'total_cents',(select coalesce(sum(amount_cents),0) from public.tips where status='paid'),
  'count',(select count(*) from public.tips where status='paid'),
  'recent',coalesce((select jsonb_agg(t) from (
    select coalesce(nullif(public_name,''),'Anonymous') as name, public_message as message, amount_cents, created_at
    from public.tips where status='paid' and publish order by created_at desc limit 12
  ) t),'[]'::jsonb)
 );
end $$;
revoke all on function public.tip_jar_feed() from public, anon;
grant execute on function public.tip_jar_feed() to authenticated, service_role;
create or replace function public.my_profile_stats()
returns table(order_count bigint, lifetime_spend bigint, points bigint)
language sql stable security invoker set search_path=public as $$
 select count(*), coalesce(sum(o.total_cents),0)::bigint,
   (select coalesce(sum(p.points),0)::bigint from public.points_ledger p where p.user_id=(select auth.uid()))
 from public.orders o where o.user_id=(select auth.uid()) and o.status in ('paid','delivered');
$$;
revoke all on function public.my_profile_stats() from public, anon;
grant execute on function public.my_profile_stats() to authenticated, service_role;

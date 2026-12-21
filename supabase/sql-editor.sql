-- Nexora Labs Supabase SQL Editor setup
-- Additive for fresh projects or the supplied migration schema. Back up existing data first.
begin;

-- 001_store.sql
create table if not exists public.products (
 id uuid primary key default gen_random_uuid(), slug text unique not null, name text not null,
 description text not null, details text not null default '', category text not null default 'Digital tools',
 price_cents integer not null check (price_cents > 0), features text[] not null default '{}',
 active boolean not null default false, is_demo boolean not null default true, created_at timestamptz not null default now()
);
-- Delivery secrets are deliberately kept outside the catalog.
create table if not exists public.product_delivery (product_id uuid primary key references public.products(id), delivery_text text not null);
create table if not exists public.orders (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id),
 discord_id text not null, stripe_session_id text unique, total_cents integer not null check(total_cents > 0),
 currency text not null default 'usd' check(currency='usd'), status text not null default 'pending' check(status in ('pending','paid','delivered','failed')),
 items jsonb not null, created_at timestamptz not null default now()
);
create table if not exists public.delivery_jobs (
 order_id uuid primary key references public.orders(id), discord_id text not null, message text not null,
 state text not null default 'queued' check(state in ('queued','processing','sent','failed')),
 attempts integer not null default 0, available_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.reviews (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id),
 rating integer not null check(rating between 1 and 5), body text not null check(char_length(body) between 10 and 2000),
 created_at timestamptz not null default now()
);
alter table public.products enable row level security;
alter table public.product_delivery enable row level security;
alter table public.orders enable row level security;
alter table public.delivery_jobs enable row level security;
alter table public.reviews enable row level security;
drop policy if exists catalog_discord on public.products;
create policy catalog_discord on public.products for select to authenticated using (active and (select auth.jwt()->'app_metadata'->>'provider')='discord');
drop policy if exists own_orders on public.orders;
create policy own_orders on public.orders for select to authenticated using (user_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'provider')='discord');
drop policy if exists reviews_read on public.reviews;
create policy reviews_read on public.reviews for select to authenticated using ((select auth.jwt()->'app_metadata'->>'provider')='discord');
drop policy if exists reviews_write on public.reviews;
create policy reviews_write on public.reviews for insert to authenticated with check (
 user_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'provider')='discord'
 and exists(select 1 from public.orders o where o.user_id=(select auth.uid()) and o.status in ('paid','delivered'))
);
revoke all on public.products, public.product_delivery, public.orders, public.delivery_jobs, public.reviews from anon, authenticated;
grant select on public.products, public.orders, public.reviews to authenticated;
grant insert(user_id,rating,body) on public.reviews to authenticated;
grant all on public.products, public.product_delivery, public.orders, public.delivery_jobs, public.reviews to service_role;
create or replace function public.confirm_payment(p_order uuid, p_session text, p_amount integer) returns void
language plpgsql security definer set search_path=public as $$
declare o public.orders; msg text;
begin
 select * into o from public.orders where id=p_order for update;
 if not found or o.stripe_session_id is distinct from p_session or o.total_cents <> p_amount then raise exception 'Order mismatch'; end if;
 if o.status in ('paid','delivered') then return; end if;
 select string_agg((item->>'name') || E'\n' || d.delivery_text, E'\n\n') into msg
 from jsonb_array_elements(o.items) item join public.product_delivery d on d.product_id=(item->>'id')::uuid;
 if msg is null or exists(select 1 from jsonb_array_elements(o.items) item left join public.product_delivery d on d.product_id=(item->>'id')::uuid where d.product_id is null) then raise exception 'Delivery configuration missing'; end if;
 update public.orders set status='paid' where id=o.id;
 insert into public.delivery_jobs(order_id,discord_id,message) values(o.id,o.discord_id,'Nexora Labs order ' || o.id || E'\n\n' || msg) on conflict do nothing;
end $$;
revoke all on function public.confirm_payment(uuid,text,integer) from public, anon, authenticated;
grant execute on function public.confirm_payment(uuid,text,integer) to service_role;
create or replace function public.claim_delivery() returns setof public.delivery_jobs
language sql security definer set search_path=public as $$
 update public.delivery_jobs set state='processing', attempts=attempts+1, updated_at=now()
 where order_id=(select order_id from public.delivery_jobs where
 (state='queued' and available_at<=now() or state='processing' and updated_at<now()-interval '5 minutes')
 and attempts<8 order by available_at for update skip locked limit 1) returning *;
$$;
revoke all on function public.claim_delivery() from public, anon, authenticated;
grant execute on function public.claim_delivery() to service_role;
insert into public.products(slug,name,description,details,category,price_cents,features,active,is_demo)
values('nexora-starter','Nexora Starter Kit','Sample product — replace with your actual offering.','This sample illustrates the product page. Configure your product and delivery before selling.','Digital tools',1900,array['Digital download','Discord delivery'],true,true) on conflict (slug) do nothing;

-- 002_store_features.sql
alter table public.products add column if not exists preview_video_url text
  check (preview_video_url is null or preview_video_url like 'https://%');
create table if not exists public.favorites (
 user_id uuid references auth.users(id) on delete cascade, product_id uuid references public.products(id) on delete cascade,
 primary key(user_id,product_id)
);
create table if not exists public.product_watches (
 user_id uuid references auth.users(id) on delete cascade, product_id uuid references public.products(id) on delete cascade,
 primary key(user_id,product_id)
);
create table if not exists public.points_ledger (
 order_id uuid primary key references public.orders(id), user_id uuid not null references auth.users(id),
 points integer not null check(points>=0), created_at timestamptz not null default now()
);
create table if not exists public.notifications (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 message text not null, read boolean not null default false, created_at timestamptz not null default now()
);
create table if not exists public.discount_codes (
 code text primary key check(code=upper(code)), percent integer not null check(percent between 1 and 90),
 active boolean not null default true, expires_at timestamptz
);
-- Activity contains no customer identifiers.
create table if not exists public.purchase_activity (
 id uuid primary key default gen_random_uuid(), product_name text not null, created_at timestamptz not null default now()
);
alter table public.favorites enable row level security;
alter table public.product_watches enable row level security;
alter table public.points_ledger enable row level security;
alter table public.notifications enable row level security;
alter table public.discount_codes enable row level security;
alter table public.purchase_activity enable row level security;
revoke all on public.favorites, public.product_watches, public.points_ledger, public.notifications, public.discount_codes, public.purchase_activity from anon, authenticated;
grant select, insert, delete on public.favorites, public.product_watches to authenticated;
grant select on public.points_ledger, public.notifications, public.purchase_activity to authenticated;
grant update(read) on public.notifications to authenticated;
grant all on public.favorites, public.product_watches, public.points_ledger, public.notifications, public.discount_codes, public.purchase_activity to service_role;
drop policy if exists own_favorites on public.favorites;
create policy own_favorites on public.favorites for all to authenticated using
 (user_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'provider')='discord')
 with check (user_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'provider')='discord');
drop policy if exists own_watches on public.product_watches;
create policy own_watches on public.product_watches for all to authenticated using
 (user_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'provider')='discord')
 with check (user_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'provider')='discord');
drop policy if exists own_points on public.points_ledger;
create policy own_points on public.points_ledger for select to authenticated using
 (user_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'provider')='discord');
drop policy if exists own_notices on public.notifications;
create policy own_notices on public.notifications for all to authenticated using
 (user_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'provider')='discord')
 with check (user_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'provider')='discord');
drop policy if exists activity_read on public.purchase_activity;
create policy activity_read on public.purchase_activity for select to authenticated using
 ((select auth.jwt()->'app_metadata'->>'provider')='discord' and created_at>now()-interval '24 hours');
create or replace function public.record_store_payment() returns trigger
language plpgsql security definer set search_path=public as $$
begin
 if new.status='paid' and old.status='pending' then
  insert into public.points_ledger(order_id,user_id,points) values(new.id,new.user_id,floor(new.total_cents*0.05)::integer) on conflict do nothing;
  insert into public.purchase_activity(product_name) select item->>'name' from jsonb_array_elements(new.items) item;
 end if;
 return new;
end $$;
drop trigger if exists store_payment_features on public.orders;
create trigger store_payment_features after update of status on public.orders for each row execute function public.record_store_payment();
create or replace function public.notify_product_update() returns trigger
language plpgsql security definer set search_path=public as $$
begin
 if new.active and (new.name,new.description,new.details,new.features,new.preview_video_url)
    is distinct from (old.name,old.description,old.details,old.features,old.preview_video_url) then
  insert into public.notifications(user_id,message)
  select user_id,new.name || ' has been updated.' from public.product_watches where product_id=new.id;
 end if;
 return new;
end $$;
drop trigger if exists product_update_notice on public.products;
create trigger product_update_notice after update on public.products for each row execute function public.notify_product_update();
revoke all on function public.record_store_payment(), public.notify_product_update() from public, anon, authenticated;

-- 003_tips_status.sql
create table if not exists public.tips (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id),
 amount_cents integer not null check(amount_cents between 100 and 100000),
 stripe_session_id text unique, status text not null default 'pending' check(status in ('pending','paid')),
 created_at timestamptz not null default now()
);
create table if not exists public.service_heartbeats (
 service text primary key, checked_at timestamptz not null default now(), healthy boolean not null
);
create table if not exists public.service_checks (
 service text not null, bucket timestamptz not null, state text not null check(state in ('operational','degraded','unknown')),
 checked_at timestamptz not null default now(), primary key(service,bucket)
);
alter table public.tips enable row level security;
alter table public.service_heartbeats enable row level security;
alter table public.service_checks enable row level security;
revoke all on public.tips, public.service_heartbeats, public.service_checks from anon, authenticated;
grant all on public.tips, public.service_heartbeats, public.service_checks to service_role;
grant select on public.tips, public.service_checks to authenticated;
drop policy if exists own_tips on public.tips;
create policy own_tips on public.tips for select to authenticated using (user_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'provider')='discord');
drop policy if exists read_checks on public.service_checks;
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

-- 004_personal_discounts.sql
-- Null recipients remain general store discounts created by administrators.
alter table public.discount_codes add column if not exists recipient_discord_id text
  check (recipient_discord_id is null or recipient_discord_id ~ '^[0-9]{17,20}$');
alter table public.discount_codes add column if not exists issued_by_discord_id text
  check (issued_by_discord_id is null or issued_by_discord_id ~ '^[0-9]{17,20}$');

-- 005_bot_commands.sql
alter table public.discount_codes add column if not exists created_at timestamptz not null default now();
create table if not exists public.licenses (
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

-- 006_profiles_tip_feed.sql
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

-- 007_customer_operations.sql
-- Staff membership is managed only by the project owner.
create table if not exists public.staff_users (
 user_id uuid primary key references auth.users(id) on delete cascade,
 created_at timestamptz not null default now()
);
create table if not exists public.support_tickets (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id),
 subject text not null check(char_length(subject) between 3 and 150),
 status text not null default 'open' check(status in ('open','closed')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.ticket_messages (
 id uuid primary key default gen_random_uuid(), ticket_id uuid not null references public.support_tickets(id) on delete cascade,
 author_id uuid not null references auth.users(id), body text not null check(char_length(body) between 1 and 4000),
 created_at timestamptz not null default now()
);
create index if not exists ticket_messages_ticket_idx on public.ticket_messages(ticket_id,created_at);
create table if not exists public.points_redemptions (
 order_id uuid primary key references public.orders(id), user_id uuid not null references auth.users(id),
 points integer not null check(points>0 and points%100=0),
 state text not null check(state in ('reserved','consumed','released')),
 created_at timestamptz not null default now()
);
alter table public.staff_users enable row level security;
alter table public.support_tickets enable row level security;
alter table public.ticket_messages enable row level security;
alter table public.points_redemptions enable row level security;
revoke all on public.staff_users,public.support_tickets,public.ticket_messages,public.points_redemptions from anon,authenticated;
grant all on public.staff_users,public.support_tickets,public.ticket_messages,public.points_redemptions to service_role;
grant select on public.support_tickets,public.ticket_messages to authenticated;

create or replace function public.is_store_staff() returns boolean
language sql stable security definer set search_path=public as $$
 select coalesce(auth.jwt()->'app_metadata'->>'provider'='discord',false)
 and exists(select 1 from public.staff_users where user_id=auth.uid());
$$;
revoke all on function public.is_store_staff() from public,anon;
grant execute on function public.is_store_staff() to authenticated;
drop policy if exists ticket_read on public.support_tickets;
create policy ticket_read on public.support_tickets for select to authenticated using (
 (select auth.jwt()->'app_metadata'->>'provider')='discord' and (user_id=(select auth.uid()) or (select public.is_store_staff()))
);
drop policy if exists message_read on public.ticket_messages;
create policy message_read on public.ticket_messages for select to authenticated using (
 exists(select 1 from public.support_tickets t where t.id=ticket_id)
);

-- Trusted callers supply the authenticated user ID. Browser callers use the wrappers below.
create or replace function public.bot_ticket_create(p_user uuid,p_subject text,p_body text) returns uuid
language plpgsql security definer set search_path=public as $$
declare t uuid;
begin
 if char_length(trim(p_subject)) not between 3 and 150 or char_length(trim(p_body)) not between 1 and 4000 then raise exception 'Invalid ticket'; end if;
 insert into public.support_tickets(user_id,subject) values(p_user,trim(p_subject)) returning id into t;
 insert into public.ticket_messages(ticket_id,author_id,body) values(t,p_user,trim(p_body));
 return t;
end $$;
create or replace function public.bot_ticket_reply(p_user uuid,p_ticket uuid,p_body text) returns void
language plpgsql security definer set search_path=public as $$
declare t public.support_tickets;
begin
 select * into t from public.support_tickets where id=p_ticket for update;
 if not found or (t.user_id<>p_user and not exists(select 1 from public.staff_users where user_id=p_user)) then raise exception 'Ticket unavailable'; end if;
 if t.status<>'open' or char_length(trim(p_body)) not between 1 and 4000 then raise exception 'Ticket closed or invalid message'; end if;
 insert into public.ticket_messages(ticket_id,author_id,body) values(p_ticket,p_user,trim(p_body));
 update public.support_tickets set updated_at=now() where id=p_ticket;
 insert into public.notifications(user_id,message) values(t.user_id,'Support ticket updated: '||t.subject);
end $$;
create or replace function public.create_support_ticket(p_subject text,p_body text) returns uuid
language plpgsql security definer set search_path=public as $$
begin
 if auth.uid() is null or coalesce(auth.jwt()->'app_metadata'->>'provider','')<>'discord' then raise exception 'Discord sign-in required'; end if;
 return public.bot_ticket_create(auth.uid(),p_subject,p_body);
end $$;
create or replace function public.reply_support_ticket(p_ticket uuid,p_body text) returns void
language plpgsql security definer set search_path=public as $$
begin
 if auth.uid() is null or coalesce(auth.jwt()->'app_metadata'->>'provider','')<>'discord' then raise exception 'Discord sign-in required'; end if;
 perform public.bot_ticket_reply(auth.uid(),p_ticket,p_body);
end $$;
create or replace function public.close_support_ticket(p_ticket uuid) returns void
language plpgsql security definer set search_path=public as $$
begin
 if not public.is_store_staff() then raise exception 'Staff access required'; end if;
 update public.support_tickets set status='closed',updated_at=now() where id=p_ticket;
end $$;
revoke all on function public.bot_ticket_create(uuid,text,text),public.bot_ticket_reply(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.bot_ticket_create(uuid,text,text),public.bot_ticket_reply(uuid,uuid,text) to service_role;
revoke all on function public.create_support_ticket(text,text),public.reply_support_ticket(uuid,text),public.close_support_ticket(uuid) from public,anon;
grant execute on function public.create_support_ticket(text,text),public.reply_support_ticket(uuid,text),public.close_support_ticket(uuid) to authenticated;

-- Balance includes pending reservations to prevent concurrent double spending.
create or replace function public.bot_points_balance(p_user_id uuid) returns bigint
language sql stable security definer set search_path=public as $$
 select coalesce((select sum(points) from public.points_ledger where user_id=p_user_id),0)
 - coalesce((select sum(points) from public.points_redemptions where user_id=p_user_id and state in ('reserved','consumed')),0);
$$;
create or replace function public.my_loyalty_balance() returns bigint
language plpgsql stable security definer set search_path=public as $$
begin
 if auth.uid() is null or coalesce(auth.jwt()->'app_metadata'->>'provider','')<>'discord' then raise exception 'Discord sign-in required'; end if;
 return public.bot_points_balance(auth.uid());
end $$;
-- Called only with server-calculated prices and verified identity.
create or replace function public.create_store_order(p_user uuid,p_discord text,p_items jsonb,p_subtotal integer,p_points integer)
returns table(order_id uuid,total_cents integer) language plpgsql security definer set search_path=public as $$
declare oid uuid; available bigint; total integer;
begin
 if p_points is null or p_points<0 or p_points%100<>0 or p_points>floor(p_subtotal/2.0) then raise exception 'Points must be multiples of 100 and at most half the subtotal'; end if;
 total:=p_subtotal-p_points;
 if total<50 then raise exception 'Minimum checkout amount is 50 cents'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,7041));
 available:=public.bot_points_balance(p_user);
 if p_points>available then raise exception 'Insufficient loyalty points'; end if;
 insert into public.orders(user_id,discord_id,total_cents,items) values(p_user,p_discord,total,p_items) returning id into oid;
 if p_points>0 then insert into public.points_redemptions(order_id,user_id,points,state) values(oid,p_user,p_points,'reserved'); end if;
 return query select oid,total;
end $$;
create or replace function public.settle_points_redemption() returns trigger
language plpgsql security definer set search_path=public as $$
begin
 if new.status in ('paid','delivered') then update public.points_redemptions set state='consumed' where order_id=new.id and state='reserved';
 elsif new.status='failed' then update public.points_redemptions set state='released' where order_id=new.id and state='reserved'; end if;
 return new;
end $$;
drop trigger if exists settle_points on public.orders;
create trigger settle_points after update of status on public.orders for each row execute function public.settle_points_redemption();
create or replace function public.expire_store_order(p_order uuid,p_session text) returns void
language plpgsql security definer set search_path=public as $$
begin
 update public.orders set status='failed' where id=p_order and stripe_session_id=p_session and status='pending';
end $$;
revoke all on function public.create_store_order(uuid,text,jsonb,integer,integer),public.expire_store_order(uuid,text),public.settle_points_redemption() from public,anon,authenticated;
grant execute on function public.create_store_order(uuid,text,jsonb,integer,integer),public.expire_store_order(uuid,text) to service_role;
revoke all on function public.my_loyalty_balance() from public,anon;
grant execute on function public.my_loyalty_balance() to authenticated;

-- Redelivery reuses the existing private delivery job and is rate limited.
create or replace function public.bot_request_redelivery(p_user uuid,p_order uuid) returns void
language plpgsql security definer set search_path=public as $$
declare o public.orders; j public.delivery_jobs;
begin
 select * into o from public.orders where id=p_order and user_id=p_user for update;
 if not found or o.status not in ('paid','delivered') then raise exception 'Order unavailable'; end if;
 select * into j from public.delivery_jobs where order_id=p_order for update;
 if not found or j.state in ('queued','processing') or j.updated_at>now()-interval '10 minutes' then raise exception 'Delivery pending or recently requested'; end if;
 update public.delivery_jobs set state='queued',attempts=0,available_at=now(),updated_at=now() where order_id=p_order;
end $$;
create or replace function public.request_redelivery(p_order uuid) returns void
language plpgsql security definer set search_path=public as $$
begin
 if auth.uid() is null or coalesce(auth.jwt()->'app_metadata'->>'provider','')<>'discord' then raise exception 'Discord sign-in required'; end if;
 perform public.bot_request_redelivery(auth.uid(),p_order);
end $$;
revoke all on function public.bot_request_redelivery(uuid,uuid) from public,anon,authenticated;
grant execute on function public.bot_request_redelivery(uuid,uuid) to service_role;
revoke all on function public.request_redelivery(uuid) from public,anon;
grant execute on function public.request_redelivery(uuid) to authenticated;
create or replace function public.my_licenses() returns table(id uuid,product_name text,active boolean,expires_at timestamptz,created_at timestamptz)
language sql stable security definer set search_path=public as $$
 select l.id,p.name,l.active,l.expires_at,l.created_at from public.licenses l join public.products p on p.id=l.product_id
 where coalesce(auth.jwt()->'app_metadata'->>'provider','')='discord' and exists(
 select 1 from auth.identities i where i.user_id=auth.uid() and i.provider='discord' and (i.provider_id=l.owner_discord_id or i.identity_data->>'sub'=l.owner_discord_id));
$$;
revoke all on function public.my_licenses() from public,anon;
grant execute on function public.my_licenses() to authenticated;

-- 008_admin_insights.sql
-- First-party aggregate traffic. Session identifiers are random per browser tab.
create table if not exists public.store_visits (
 id bigint generated always as identity primary key,
 session_id uuid not null, path text not null,
 created_at timestamptz not null default now()
);
create index if not exists store_visits_created_idx on public.store_visits(created_at);
create table if not exists public.account_profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 display_name text check(char_length(display_name) between 1 and 64),
 last_seen_at timestamptz, updated_at timestamptz not null default now()
);
create table if not exists public.admin_audit (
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
drop policy if exists own_account_profile on public.account_profiles;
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

-- 009_remove_redelivery.sql
-- Retire customer-requested redelivery. Initial paid-order delivery remains enabled.
drop function if exists public.request_redelivery(uuid);
drop function if exists public.bot_request_redelivery(uuid,uuid);

-- 010_support_workspace.sql
-- Ticket categories and per-account read receipts for the support workspace.
alter table public.support_tickets add column if not exists category text not null default 'general'
 check(category in ('general','billing','product','license','technical'));
create table if not exists public.ticket_reads (
 ticket_id uuid not null references public.support_tickets(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 read_at timestamptz not null default now(),
 primary key(ticket_id,user_id)
);
alter table public.ticket_reads enable row level security;
revoke all on public.ticket_reads from anon,authenticated;
grant select on public.ticket_reads to authenticated;
grant all on public.ticket_reads to service_role;
drop policy if exists own_ticket_reads on public.ticket_reads;
create policy own_ticket_reads on public.ticket_reads for select to authenticated
 using(user_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'provider')='discord');

create or replace function public.create_categorized_support_ticket(p_subject text,p_body text,p_category text) returns uuid
language plpgsql security definer set search_path=public as $$
declare t uuid;
begin
 if p_category is null or p_category not in ('general','billing','product','license','technical') then raise exception 'Invalid category'; end if;
 t:=public.create_support_ticket(p_subject,p_body);
 update public.support_tickets set category=p_category where id=t;
 return t;
end $$;
create or replace function public.bot_ticket_create_categorized(p_user uuid,p_subject text,p_body text,p_category text) returns uuid
language plpgsql security definer set search_path=public as $$
declare t uuid;
begin
 if p_category is null or p_category not in ('general','billing','product','license','technical') then raise exception 'Invalid category'; end if;
 t:=public.bot_ticket_create(p_user,p_subject,p_body);
 update public.support_tickets set category=p_category where id=t;
 return t;
end $$;
revoke all on function public.bot_ticket_create_categorized(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.bot_ticket_create_categorized(uuid,text,text,text) to service_role;

create or replace function public.mark_support_ticket_read(p_ticket uuid) returns void
language plpgsql security definer set search_path=public as $$
begin
 if auth.uid() is null or coalesce(auth.jwt()->'app_metadata'->>'provider','')<>'discord' then raise exception 'Discord sign-in required'; end if;
 if not exists(select 1 from public.support_tickets where id=p_ticket and (user_id=auth.uid() or public.is_store_staff())) then raise exception 'Ticket unavailable'; end if;
 insert into public.ticket_reads(ticket_id,user_id,read_at) values(p_ticket,auth.uid(),now())
 on conflict(ticket_id,user_id) do update set read_at=excluded.read_at;
end $$;

create or replace function public.resolve_support_ticket(p_ticket uuid) returns void
language plpgsql security definer set search_path=public as $$
declare t public.support_tickets;
begin
 if auth.uid() is null or coalesce(auth.jwt()->'app_metadata'->>'provider','')<>'discord' then raise exception 'Discord sign-in required'; end if;
 select * into t from public.support_tickets where id=p_ticket for update;
 if not found or (t.user_id<>auth.uid() and not public.is_store_staff()) then raise exception 'Ticket unavailable'; end if;
 if t.status='closed' then return; end if;
 update public.support_tickets set status='closed',updated_at=now() where id=p_ticket;
 if t.user_id<>auth.uid() then
  insert into public.notifications(user_id,message) values(t.user_id,'Support ticket closed: '||t.subject);
 end if;
end $$;
revoke all on function public.create_categorized_support_ticket(text,text,text),public.mark_support_ticket_read(uuid),public.resolve_support_ticket(uuid) from public,anon;
grant execute on function public.create_categorized_support_ticket(text,text,text),public.mark_support_ticket_read(uuid),public.resolve_support_ticket(uuid) to authenticated;

commit;

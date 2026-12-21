alter table public.products add column if not exists preview_video_url text
  check (preview_video_url is null or preview_video_url like 'https://%');
create table public.favorites (
 user_id uuid references auth.users(id) on delete cascade, product_id uuid references public.products(id) on delete cascade,
 primary key(user_id,product_id)
);
create table public.product_watches (
 user_id uuid references auth.users(id) on delete cascade, product_id uuid references public.products(id) on delete cascade,
 primary key(user_id,product_id)
);
create table public.points_ledger (
 order_id uuid primary key references public.orders(id), user_id uuid not null references auth.users(id),
 points integer not null check(points>=0), created_at timestamptz not null default now()
);
create table public.notifications (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 message text not null, read boolean not null default false, created_at timestamptz not null default now()
);
create table public.discount_codes (
 code text primary key check(code=upper(code)), percent integer not null check(percent between 1 and 90),
 active boolean not null default true, expires_at timestamptz
);
-- Activity contains no customer identifiers.
create table public.purchase_activity (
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
create policy own_favorites on public.favorites for all to authenticated using
 (user_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'provider')='discord')
 with check (user_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'provider')='discord');
create policy own_watches on public.product_watches for all to authenticated using
 (user_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'provider')='discord')
 with check (user_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'provider')='discord');
create policy own_points on public.points_ledger for select to authenticated using
 (user_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'provider')='discord');
create policy own_notices on public.notifications for all to authenticated using
 (user_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'provider')='discord')
 with check (user_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'provider')='discord');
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
create trigger product_update_notice after update on public.products for each row execute function public.notify_product_update();
revoke all on function public.record_store_payment(), public.notify_product_update() from public, anon, authenticated;

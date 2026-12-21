create table public.products (
 id uuid primary key default gen_random_uuid(), slug text unique not null, name text not null,
 description text not null, details text not null default '', category text not null default 'Digital tools',
 price_cents integer not null check (price_cents > 0), features text[] not null default '{}',
 active boolean not null default false, is_demo boolean not null default true, created_at timestamptz not null default now()
);
-- Delivery secrets are deliberately kept outside the catalog.
create table public.product_delivery (product_id uuid primary key references public.products(id), delivery_text text not null);
create table public.orders (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id),
 discord_id text not null, stripe_session_id text unique, total_cents integer not null check(total_cents > 0),
 currency text not null default 'usd' check(currency='usd'), status text not null default 'pending' check(status in ('pending','paid','delivered','failed')),
 items jsonb not null, created_at timestamptz not null default now()
);
create table public.delivery_jobs (
 order_id uuid primary key references public.orders(id), discord_id text not null, message text not null,
 state text not null default 'queued' check(state in ('queued','processing','sent','failed')),
 attempts integer not null default 0, available_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.reviews (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id),
 rating integer not null check(rating between 1 and 5), body text not null check(char_length(body) between 10 and 2000),
 created_at timestamptz not null default now()
);
alter table public.products enable row level security;
alter table public.product_delivery enable row level security;
alter table public.orders enable row level security;
alter table public.delivery_jobs enable row level security;
alter table public.reviews enable row level security;
create policy catalog_discord on public.products for select to authenticated using (active and (select auth.jwt()->'app_metadata'->>'provider')='discord');
create policy own_orders on public.orders for select to authenticated using (user_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'provider')='discord');
create policy reviews_read on public.reviews for select to authenticated using ((select auth.jwt()->'app_metadata'->>'provider')='discord');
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
values('nexora-starter','Nexora Starter Kit','Sample product — replace with your actual offering.','This sample illustrates the product page. Configure your product and delivery before selling.','Digital tools',1900,array['Digital download','Discord delivery'],true,true);

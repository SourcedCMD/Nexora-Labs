-- Staff membership is managed only by the project owner.
create table public.staff_users (
 user_id uuid primary key references auth.users(id) on delete cascade,
 created_at timestamptz not null default now()
);
create table public.support_tickets (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id),
 subject text not null check(char_length(subject) between 3 and 150),
 status text not null default 'open' check(status in ('open','closed')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.ticket_messages (
 id uuid primary key default gen_random_uuid(), ticket_id uuid not null references public.support_tickets(id) on delete cascade,
 author_id uuid not null references auth.users(id), body text not null check(char_length(body) between 1 and 4000),
 created_at timestamptz not null default now()
);
create index ticket_messages_ticket_idx on public.ticket_messages(ticket_id,created_at);
create table public.points_redemptions (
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
create policy ticket_read on public.support_tickets for select to authenticated using (
 (select auth.jwt()->'app_metadata'->>'provider')='discord' and (user_id=(select auth.uid()) or (select public.is_store_staff()))
);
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

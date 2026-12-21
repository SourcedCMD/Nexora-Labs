-- Ticket categories and per-account read receipts for the support workspace.
alter table public.support_tickets add column if not exists category text not null default 'general'
 check(category in ('general','billing','product','license','technical'));
create table public.ticket_reads (
 ticket_id uuid not null references public.support_tickets(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 read_at timestamptz not null default now(),
 primary key(ticket_id,user_id)
);
alter table public.ticket_reads enable row level security;
revoke all on public.ticket_reads from anon,authenticated;
grant select on public.ticket_reads to authenticated;
grant all on public.ticket_reads to service_role;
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

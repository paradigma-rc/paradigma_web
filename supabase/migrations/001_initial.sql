-- Fresh or explicitly approved development Supabase project only.
-- Do not run this against an existing production schema without reviewing conflicts.
begin;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table private.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists(select 1 from private.admin_users a where a.user_id = (select auth.uid())) $$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

create table public.research (
  id uuid primary key default gen_random_uuid(),
  title_ar text not null check(char_length(title_ar) between 1 and 180),
  title_en text not null check(char_length(title_en) between 1 and 180),
  summary_ar text not null default '' check(char_length(summary_ar)<=4000),
  summary_en text not null default '' check(char_length(summary_en)<=4000),
  author text,
  category text not null check(category in ('research','papers','publications')),
  document_url text check(document_url is null or document_url ~ '^https://'),
  published boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.news (
  id uuid primary key default gen_random_uuid(),
  title_ar text not null check(char_length(title_ar) between 1 and 180),
  title_en text not null check(char_length(title_en) between 1 and 180),
  summary_ar text not null default '' check(char_length(summary_ar)<=4000),
  summary_en text not null default '' check(char_length(summary_en)<=4000),
  published boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.events (
  id uuid primary key default gen_random_uuid(),
  title_ar text not null check(char_length(title_ar) between 1 and 180),
  title_en text not null check(char_length(title_en) between 1 and 180),
  summary_ar text not null default '' check(char_length(summary_ar)<=4000),
  summary_en text not null default '' check(char_length(summary_en)<=4000),
  starts_at timestamptz not null,
  mode text not null default 'onsite' check(mode in ('onsite','online')),
  capacity integer not null check(capacity between 1 and 100000),
  published boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete cascade,
  status text not null default 'confirmed' check(status in ('confirmed','cancelled')),
  created_at timestamptz not null default now(),
  unique(user_id,event_id)
);
create table public.membership_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  reason text not null check(char_length(reason) between 1 and 4000),
  status text not null default 'pending' check(status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);
create unique index membership_pending_unique on public.membership_requests(user_id) where status='pending';
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject text not null check(char_length(subject) between 1 and 180),
  message text not null check(char_length(message) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index bookings_event on public.bookings(event_id,status);
create index bookings_user on public.bookings(user_id);
create index requests_user on public.membership_requests(user_id);
create index messages_user on public.messages(user_id);
create index events_public on public.events(starts_at) where published;
create index research_public on public.research(created_at desc) where published;
create index news_public on public.news(created_at desc) where published;
do $$
declare tbl text;
begin
 foreach tbl in array array['research','news','events','bookings','membership_requests','messages'] loop
  execute format('alter table public.%I enable row level security',tbl);
  execute format('revoke all on public.%I from public, anon, authenticated',tbl);
 end loop;
 foreach tbl in array array['research','news','events'] loop
  execute format('grant select on public.%I to anon, authenticated',tbl);
  execute format('grant insert, update, delete on public.%I to authenticated',tbl);
  execute format('create policy public_read on public.%I for select to anon, authenticated using (published or public.is_admin())',tbl);
  execute format('create policy admin_write on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())',tbl);
 end loop;
end $$;
grant select on public.bookings,public.membership_requests,public.messages to authenticated;
grant insert(user_id,reason) on public.membership_requests to authenticated;
grant update(status) on public.membership_requests to authenticated;
grant insert(user_id,subject,message) on public.messages to authenticated;
create policy booking_read on public.bookings for select to authenticated using(user_id=(select auth.uid()) or public.is_admin());
create policy membership_read on public.membership_requests for select to authenticated using(user_id=(select auth.uid()) or public.is_admin());
create policy membership_create on public.membership_requests for insert to authenticated with check(user_id=(select auth.uid()) and status='pending');
create policy membership_admin_update on public.membership_requests for update to authenticated using(public.is_admin()) with check(public.is_admin());
create policy message_read on public.messages for select to authenticated using(user_id=(select auth.uid()) or public.is_admin());
create policy message_create on public.messages for insert to authenticated with check(user_id=(select auth.uid()));

-- Serialize capacity checks on the event row. The client cannot write bookings directly.
create or replace function public.book_event(event_id_input uuid) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare actor uuid := auth.uid(); max_capacity integer; current_count integer; result uuid;
begin
 if actor is null then raise exception 'Authentication required'; end if;
 select e.capacity into max_capacity from public.events e
  where e.id=event_id_input and e.published and e.starts_at>now() for update;
 if not found then raise exception 'Event unavailable'; end if;
 select b.id into result from public.bookings b where b.event_id=event_id_input and b.user_id=actor and b.status='confirmed';
 if found then return result; end if;
 select count(*)::integer into current_count from public.bookings b where b.event_id=event_id_input and b.status='confirmed';
 if current_count>=max_capacity then raise exception 'Event full'; end if;
 insert into public.bookings(user_id,event_id,status) values(actor,event_id_input,'confirmed')
 on conflict(user_id,event_id) do update set status='confirmed' returning id into result;
 return result;
end $$;
revoke all on function public.book_event(uuid) from public,anon;
grant execute on function public.book_event(uuid) to authenticated;
commit;

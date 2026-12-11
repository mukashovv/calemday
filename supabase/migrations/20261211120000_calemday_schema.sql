-- Calemday data in its own schema inside the shared SuperTable Supabase project.
-- Run once in Supabase → SQL Editor, only after review. It does not touch SuperTable's tables.
-- Afterwards: Settings → API (Data API) → Exposed schemas → add "calemday".
begin;

create schema if not exists calemday;
revoke all on schema calemday from public, anon;
grant usage on schema calemday to authenticated, service_role;

-- Events: each user sees and changes only their own rows.
create table calemday.events (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 title text not null check (length(trim(title)) between 1 and 200),
 date date not null,
 start_time time,
 end_time time,
 repeat text not null default 'none' check (repeat in ('none','daily','weekly','monthly','yearly')),
 until date,
 color text not null default 'mint' check (color in ('mint','amber','rose','blue','lilac')),
 notes text not null default '' check (length(notes)<=4000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check (until is null or until>=date),
 check (end_time is null or (start_time is not null and end_time>start_time))
);
create index events_owner_date on calemday.events(user_id,date);

create function calemday.touch_updated_at() returns trigger language plpgsql set search_path='' as $$
begin new.updated_at := now(); return new; end $$;
create trigger events_touch before update on calemday.events for each row execute function calemday.touch_updated_at();

alter table calemday.events enable row level security;
revoke all on calemday.events from public, anon, authenticated;
grant select,insert,update,delete on calemday.events to authenticated;
grant all on calemday.events to service_role;
create policy events_select on calemday.events for select to authenticated using ((select auth.uid())=user_id);
create policy events_insert on calemday.events for insert to authenticated with check ((select auth.uid())=user_id);
create policy events_update on calemday.events for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy events_delete on calemday.events for delete to authenticated using ((select auth.uid())=user_id);

-- Plans: users can read their own plan but never change it.
-- Rows are written only by an admin in SQL Editor or by a payment webhook with the service_role key.
-- No row means the free Calemday plan.
create table calemday.entitlements (
 user_id uuid primary key references auth.users(id) on delete cascade,
 plan text not null default 'free' check (plan in ('free','bundle')),
 valid_until timestamptz,
 updated_at timestamptz not null default now()
);
alter table calemday.entitlements enable row level security;
revoke all on calemday.entitlements from public, anon, authenticated;
grant select on calemday.entitlements to authenticated;
grant all on calemday.entitlements to service_role;
create policy entitlements_select_own on calemday.entitlements for select to authenticated using ((select auth.uid())=user_id);

-- One call for both sites: is the "Calemday + SuperTable" plan active for the signed-in user?
create function calemday.has_bundle() returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from calemday.entitlements e where e.user_id=(select auth.uid()) and e.plan='bundle' and (e.valid_until is null or e.valid_until>now()));
$$;
revoke all on function calemday.has_bundle() from public, anon;
grant execute on function calemday.has_bundle() to authenticated, service_role;

commit;

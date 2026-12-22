-- Week view: "done" marks, order inside a day, and the "Someday" list.
-- Run once in Supabase → SQL Editor after review. Only adds two tables; events and SuperTable are not touched.
-- The site also works before this runs: marks and Someday then stay in the browser and move here later.
begin;

-- One row per event and day (a repeating event is ticked separately on every day).
-- task = typed in the week view: while not done, it moves on to today.
create table calemday.week_marks (
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 event_id uuid not null references calemday.events(id) on delete cascade,
 day date not null,
 done boolean not null default false,
 task boolean not null default false,
 position double precision,
 updated_at timestamptz not null default now(),
 primary key (user_id, event_id, day)
);
create index week_marks_event on calemday.week_marks(event_id);

create table calemday.someday (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 title text not null check (length(trim(title)) between 1 and 200),
 notes text not null default '' check (length(notes)<=4000),
 done boolean not null default false,
 position double precision not null default 0,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index someday_owner on calemday.someday(user_id);

create trigger week_marks_touch before update on calemday.week_marks for each row execute function calemday.touch_updated_at();
create trigger someday_touch before update on calemday.someday for each row execute function calemday.touch_updated_at();

alter table calemday.week_marks enable row level security;
alter table calemday.someday enable row level security;
revoke all on calemday.week_marks, calemday.someday from public, anon, authenticated;
grant select,insert,update,delete on calemday.week_marks, calemday.someday to authenticated;
grant all on calemday.week_marks, calemday.someday to service_role;

-- A mark must belong to the user and point at the user's own event.
create policy week_marks_own on calemday.week_marks for all to authenticated
 using ((select auth.uid())=user_id)
 with check ((select auth.uid())=user_id and exists(select 1 from calemday.events e where e.id=event_id and e.user_id=(select auth.uid())));
create policy someday_own on calemday.someday for all to authenticated
 using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);

notify pgrst, 'reload schema';
commit;

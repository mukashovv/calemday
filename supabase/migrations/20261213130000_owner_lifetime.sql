-- The owner's account (the same one SuperTable treats as its manager) gets Calemday + SuperTable with no end date.
-- Run once in Supabase → SQL Editor. Safe to run again.
insert into calemday.entitlements(user_id, plan, valid_until, updated_at)
select id, 'bundle', null, now() from auth.users
where lower(email)='growfinansy@gmail.com' and email_confirmed_at is not null and deleted_at is null
on conflict (user_id) do update set plan='bundle', valid_until=null, updated_at=now();

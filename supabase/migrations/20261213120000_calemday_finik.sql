-- Calemday's own plans, paid with Finik from the account page.
--   free      : up to 3 events a day (enforced here), 2 themes, no year/6-year views (enforced in the app)
--   calemday  : 1194 som for half a year, renewable
--   bundle    : 2300 som for a year, renewable; also extends SuperTable access and shows SuperTable payments
-- Run once in Supabase → SQL Editor after review, then deploy the two edge functions (see README).
begin;

alter table calemday.entitlements drop constraint if exists entitlements_plan_check;
alter table calemday.entitlements add constraint entitlements_plan_check check (plan in ('free','calemday','bundle'));

create table calemday.finik_orders (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 plan text not null check (plan in ('calemday','bundle')),
 months integer generated always as (case plan when 'calemday' then 6 when 'bundle' then 12 end) stored,
 amount integer generated always as (case plan when 'calemday' then 1194 when 'bundle' then 2300 end) stored,
 created_at timestamptz not null default now(),
 transaction_id text unique,
 settled_at timestamptz
);
create index finik_orders_user_created on calemday.finik_orders(user_id, created_at);
alter table calemday.finik_orders enable row level security;
revoke all on calemday.finik_orders from public, anon, authenticated;
grant all on calemday.finik_orders to service_role;

-- The plan in force right now: an expired paid plan counts as free.
create function calemday.plan_of(u uuid) returns text language sql stable security definer set search_path='' as $$
 select coalesce((select e.plan from calemday.entitlements e
   where e.user_id=u and e.plan<>'free' and (e.valid_until is null or e.valid_until>now())),'free');
$$;
revoke all on function calemday.plan_of(uuid) from public, anon, authenticated;

-- What the account page shows.
create function calemday.my_plan() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('plan',calemday.plan_of((select auth.uid())),
   'valid_until',(select e.valid_until from calemday.entitlements e where e.user_id=(select auth.uid()) and calemday.plan_of(e.user_id)<>'free'));
$$;
revoke all on function calemday.my_plan() from public, anon;
grant execute on function calemday.my_plan() to authenticated;

-- has_bundle() keeps working for older clients, now honouring the end date.
create or replace function calemday.has_bundle() returns boolean language sql stable security definer set search_path='' as $$
 select calemday.plan_of((select auth.uid()))='bundle';
$$;

-- Free plan: at most 3 events stored on one date.
create function calemday.free_day_limit() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if calemday.plan_of(new.user_id)='free' and (select count(*) from calemday.events
     where user_id=new.user_id and date=new.date and id<>new.id) >= 3 then
   raise exception 'DAY_LIMIT' using hint='The free plan allows 3 events a day.';
 end if;
 return new;
end $$;
create trigger events_free_day_limit before insert or update of date on calemday.events
 for each row execute function calemday.free_day_limit();

-- Called by the calemday-checkout edge function (service_role only).
create function public.calemday_finik_order(p_owner uuid, p_plan text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o calemday.finik_orders;
begin
 if p_plan='bundle' and not exists(select 1 from st_private.accounts where owner=p_owner) then raise exception 'NO_ACCOUNT'; end if;
 if (select count(*) from calemday.finik_orders where user_id=p_owner and created_at>now()-interval '10 minutes') >= 20 then raise exception 'RATE_LIMIT'; end if;
 insert into calemday.finik_orders(user_id, plan) values (p_owner, p_plan) returning * into o;
 return jsonb_build_object('id',o.id,'amount',o.amount);
end $$;

-- Called by the calemday-webhook edge function after Finik confirms the payment (service_role only).
-- Each payment adds its term (half a year or a year) to whatever is left; paying for the bundle keeps the higher plan.
create function public.calemday_finik_settle(p_order uuid, p_transaction text, p_amount numeric) returns void
language plpgsql security definer set search_path='' as $$
declare o calemday.finik_orders; cur calemday.entitlements; base timestamptz; expiry timestamptz; st timestamptz;
begin
 select * into strict o from calemday.finik_orders where id=p_order for update;
 if p_amount is distinct from o.amount or nullif(trim(p_transaction),'') is null then raise exception 'INVALID_PAYMENT'; end if;
 if o.transaction_id=p_transaction then return; end if;
 if o.transaction_id is not null then raise exception 'ALREADY_PAID'; end if;
 select * into cur from calemday.entitlements where user_id=o.user_id for update;
 base:=greatest(now(), case when calemday.plan_of(o.user_id)<>'free' then cur.valid_until end);
 expiry:=base+make_interval(months=>o.months);
 insert into calemday.entitlements(user_id, plan, valid_until, updated_at)
 values (o.user_id, o.plan, expiry, now())
 on conflict (user_id) do update set
   plan=case when calemday.plan_of(o.user_id)='bundle' then 'bundle' else o.plan end,
   valid_until=case when calemday.entitlements.plan<>'free' and calemday.entitlements.valid_until is null
                     and calemday.plan_of(o.user_id)<>'free' then null else expiry end,
   updated_at=now();
 if o.plan='bundle' then
   -- Same rule SuperTable uses for its own Finik payments: a year of SuperTable.
   perform 1 from st_private.accounts where owner=o.user_id for update;
   st:=st_private.regional_access_until(o.user_id);
   update st_private.accounts
     set paid=true,
         paid_until=greatest(paid_until, greatest(now(), st_private.trial_until(o.user_id), case when isfinite(st) then st end)+make_interval(months=>o.months)),
         access_notice_pending=true
   where owner=o.user_id and not (paid and paid_until is null);
 end if;
 update calemday.finik_orders set transaction_id=p_transaction, settled_at=now() where id=o.id;
end $$;

revoke all on function public.calemday_finik_order(uuid,text), public.calemday_finik_settle(uuid,text,numeric) from public, anon, authenticated;
grant execute on function public.calemday_finik_order(uuid,text), public.calemday_finik_settle(uuid,text,numeric) to service_role;

-- Bundle: SuperTable payments and reminders shown read-only in Calemday.
create function calemday.supertable_debts() returns jsonb language sql stable security definer set search_path='' as $$
 select case when calemday.plan_of((select auth.uid()))='bundle' then
   coalesce((select jsonb_agg(r.data) from st_private.records r where r.owner=(select auth.uid()) and r.kind='debts'),'[]'::jsonb)
 else '[]'::jsonb end;
$$;
revoke all on function calemday.supertable_debts() from public, anon;
grant execute on function calemday.supertable_debts() to authenticated;

commit;

-- Paying for "Calemday + SuperTable" with Finik, inside the Calemday account page.
-- Reuses SuperTable's Finik orders, so one payment extends SuperTable access exactly as a SuperTable
-- payment would, and also switches on the Calemday bundle until the same date.
-- Run once in Supabase → SQL Editor after review, then deploy the two edge functions (see README).
begin;

-- Which SuperTable Finik orders were started from Calemday.
create table calemday.finik_orders (
 order_id uuid primary key references st_private.finik_orders(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now()
);
alter table calemday.finik_orders enable row level security;
revoke all on calemday.finik_orders from public, anon, authenticated;
grant all on calemday.finik_orders to service_role;

-- Called by the calemday-checkout edge function (service_role only).
create function public.calemday_finik_order(p_owner uuid, p_months integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o jsonb;
begin
 -- SuperTable keeps one account row per user; make sure it exists for people who signed up elsewhere.
 if not exists(select 1 from st_private.accounts where owner=p_owner) then raise exception 'NO_ACCOUNT'; end if;
 o := public.st_finik_order(p_owner, p_months);
 insert into calemday.finik_orders(order_id, user_id) values ((o->>'id')::uuid, p_owner);
 return o;
end $$;

-- Called by the calemday-webhook edge function after Finik confirms the payment (service_role only).
create function public.calemday_finik_settle(p_order uuid, p_transaction text, p_amount numeric) returns void
language plpgsql security definer set search_path='' as $$
declare owner_id uuid; access timestamptz;
begin
 select user_id into strict owner_id from calemday.finik_orders where order_id=p_order;
 perform public.st_finik_settle(p_order, p_transaction, p_amount);
 select paid_until into access from st_private.accounts where owner=owner_id;
 insert into calemday.entitlements(user_id, plan, valid_until, updated_at)
 values (owner_id, 'bundle', access, now())
 on conflict (user_id) do update set plan='bundle',
   valid_until=case when calemday.entitlements.plan='bundle' and calemday.entitlements.valid_until is null then null
                    else greatest(coalesce(calemday.entitlements.valid_until, excluded.valid_until), excluded.valid_until) end,
   updated_at=now();
end $$;

revoke all on function public.calemday_finik_order(uuid,integer), public.calemday_finik_settle(uuid,text,numeric) from public, anon, authenticated;
grant execute on function public.calemday_finik_order(uuid,integer), public.calemday_finik_settle(uuid,text,numeric) to service_role;

-- The Calemday account page shows when the bundle ends.
create function calemday.bundle_until() returns timestamptz language sql stable security invoker set search_path='' as $$
 select case when e.valid_until is null then 'infinity'::timestamptz else e.valid_until end
 from calemday.entitlements e where e.user_id=(select auth.uid()) and e.plan='bundle';
$$;
revoke all on function calemday.bundle_until() from public, anon;
grant execute on function calemday.bundle_until() to authenticated;

commit;

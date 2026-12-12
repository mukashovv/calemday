import {test} from 'node:test';import assert from 'node:assert/strict';import {PGlite} from '@electric-sql/pglite';import {readFile,readdir} from 'node:fs/promises';
const A='11111111-1111-1111-1111-111111111111',B='22222222-2222-2222-2222-222222222222';
async function database(){
 const db=new PGlite();await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;insert into auth.users values ('${A}'),('${B}');`);
 // Minimal stand-in for SuperTable's Finik tables and functions (they live in the SuperTable repo).
 await db.exec(`create schema st_private;create table st_private.accounts(owner uuid primary key,paid boolean not null default false,paid_until timestamptz);
  create table st_private.finik_orders(id uuid primary key default gen_random_uuid(),owner uuid not null references st_private.accounts(owner),months int not null,amount int not null,transaction_id text,settled_at timestamptz);
  create function public.st_finik_order(p_owner uuid,p_months integer) returns jsonb language plpgsql security definer as $f$ declare o st_private.finik_orders; begin insert into st_private.finik_orders(owner,months,amount) values(p_owner,p_months,case p_months when 1 then 320 else 1999 end) returning * into o; return jsonb_build_object('id',o.id,'amount',o.amount); end $f$;
  create function public.st_finik_settle(p_order uuid,p_transaction text,p_amount numeric) returns void language plpgsql security definer as $f$ declare o st_private.finik_orders; begin select * into strict o from st_private.finik_orders where id=p_order; if p_amount<>o.amount then raise exception 'INVALID_PAYMENT'; end if; update st_private.accounts set paid=true,paid_until=greatest(coalesce(paid_until,now()),now())+make_interval(months=>o.months) where owner=o.owner; update st_private.finik_orders set transaction_id=p_transaction,settled_at=now() where id=o.id; end $f$;
  insert into st_private.accounts(owner) values ('${A}');`);
 const files=(await readdir(new URL('../supabase/migrations/',import.meta.url))).filter(f=>f.endsWith('.sql')).sort();
 for(const f of files)await db.exec(await readFile(new URL('../supabase/migrations/'+f,import.meta.url),'utf8'));
 return db;
}
const as=(db,id)=>db.exec(`reset role;set role authenticated;set request.jwt.claim.sub='${id}'`);
test('calemday.events isolates two accounts and rejects anonymous access',async()=>{
 const db=await database();
 await as(db,A);await db.exec(`insert into calemday.events(title,date) values ('private','2026-12-10')`);
 assert.equal((await db.query('select * from calemday.events')).rows.length,1);
 await assert.rejects(db.exec(`update calemday.events set user_id='${B}'`));
 await as(db,B);assert.equal((await db.query('select * from calemday.events')).rows.length,0);
 await assert.rejects(db.exec(`insert into calemday.events(user_id,title,date) values ('${A}','bad','2026-12-10')`));
 await db.exec('delete from calemday.events');
 await db.exec('reset role;set role anon');await assert.rejects(db.query('select * from calemday.events'));
 await as(db,A);assert.equal((await db.query('select * from calemday.events')).rows.length,1);
 await db.exec("update calemday.events set title='updated'");assert.equal((await db.query("select title from calemday.events")).rows[0].title,'updated');
 await db.exec('delete from calemday.events');assert.equal((await db.query('select * from calemday.events')).rows.length,0);
 await db.close();
});
test('plans are readable only by their owner and cannot be self-granted',async()=>{
 const db=await database();
 await as(db,A);assert.equal((await db.query('select calemday.has_bundle() as ok')).rows[0].ok,false);
 await assert.rejects(db.exec(`insert into calemday.entitlements(user_id,plan) values ('${A}','bundle')`));
 await db.exec(`reset role;set role service_role;insert into calemday.entitlements(user_id,plan,valid_until) values ('${A}','bundle',now()+interval '30 days'),('${B}','bundle',now()-interval '1 day')`);
 await as(db,A);assert.equal((await db.query('select calemday.has_bundle() as ok')).rows[0].ok,true);assert.equal((await db.query('select * from calemday.entitlements')).rows.length,1);
 await assert.rejects(db.exec(`update calemday.entitlements set valid_until=null`));
 await as(db,B);assert.equal((await db.query('select calemday.has_bundle() as ok')).rows[0].ok,false,'expired plan');
 await db.exec('reset role;set role anon');await assert.rejects(db.query('select calemday.has_bundle()'));
 await db.close();
});

test('a Finik payment from Calemday switches on the bundle until the SuperTable date',async()=>{
 const db=await database();
 await db.exec('reset role;set role service_role');
 await assert.rejects(db.query(`select public.calemday_finik_order('${B}',1)`),/NO_ACCOUNT/);
 const order=(await db.query(`select public.calemday_finik_order('${A}',12) as o`)).rows[0].o;
 await assert.rejects(db.query(`select public.calemday_finik_settle('${order.id}','tx-1',1)`));
 await db.query(`select public.calemday_finik_settle('${order.id}','tx-1',${order.amount})`);
 await db.exec('reset role');const until=(await db.query(`select paid_until from st_private.accounts where owner='${A}'`)).rows[0].paid_until;
 await as(db,A);
 assert.equal((await db.query('select calemday.has_bundle() as b')).rows[0].b,true);
 assert.equal((await db.query('select calemday.bundle_until() as u')).rows[0].u.getTime(),until.getTime());
 await assert.rejects(db.query(`select public.calemday_finik_order('${A}',1)`));
 await as(db,B);assert.equal((await db.query('select calemday.has_bundle() as b')).rows[0].b,false);
});

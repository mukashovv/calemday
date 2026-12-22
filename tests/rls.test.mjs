import {test} from 'node:test';import assert from 'node:assert/strict';import {PGlite} from '@electric-sql/pglite';import {readFile,readdir} from 'node:fs/promises';
const A='11111111-1111-1111-1111-111111111111',B='22222222-2222-2222-2222-222222222222';
async function database(){
 const db=new PGlite();await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,deleted_at timestamptz);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;insert into auth.users(id) values ('${A}'),('${B}');`);
 // Minimal stand-in for SuperTable's tables and helpers (they live in the SuperTable repo).
 await db.exec(`create schema st_private;create table st_private.accounts(owner uuid primary key,paid boolean not null default false,paid_until timestamptz,access_notice_pending boolean default false);
  create table st_private.records(owner uuid,kind text,key text,rev int,data jsonb,primary key(owner,kind,key));
  create function st_private.regional_access_until(u uuid) returns timestamptz language sql as $f$ select paid_until from st_private.accounts where owner=u $f$;
  create function st_private.trial_until(u uuid) returns timestamptz language sql as $f$ select null::timestamptz $f$;
  insert into st_private.accounts(owner) values ('${A}');
  insert into st_private.records values ('${A}','debts','d1',1,'{"name":"Кредит"}'),('${B}','debts','d2',1,'{"name":"Чужой"}');`);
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

test('Calemday plans: Finik orders, half-year renewals, bundle extends SuperTable, free day limit',async()=>{
 const db=await database();
 const plan=async id=>{await as(db,id);return (await db.query('select calemday.my_plan() as p')).rows[0].p;};
 // Free: 3 events per date.
 await as(db,B);for(let i=0;i<3;i++)await db.exec(`insert into calemday.events(title,date) values ('e${i}','2026-12-10')`);
 await assert.rejects(db.exec(`insert into calemday.events(title,date) values ('e4','2026-12-10')`),/DAY_LIMIT/);
 await db.exec(`insert into calemday.events(title,date) values ('other day','2026-12-11')`);
 assert.equal((await plan(B)).plan,'free');
 await db.exec('reset role;set role service_role');
 await assert.rejects(db.query(`select public.calemday_finik_order('${B}','bundle')`),/NO_ACCOUNT/);
 await assert.rejects(db.query(`select public.calemday_finik_order('${B}','gold')`));
 const o1=(await db.query(`select public.calemday_finik_order('${B}','calemday') as o`)).rows[0].o;assert.equal(o1.amount,1194);
 await assert.rejects(db.query(`select public.calemday_finik_settle('${o1.id}','tx-1',1)`),/INVALID_PAYMENT/);
 await db.query(`select public.calemday_finik_settle('${o1.id}','tx-1',1194)`);await db.query(`select public.calemday_finik_settle('${o1.id}','tx-1',1194)`);
 let p=await plan(B);assert.equal(p.plan,'calemday');const first=new Date(p.valid_until);assert.ok(first-Date.now()>170*864e5&&first-Date.now()<190*864e5);
 await db.exec(`insert into calemday.events(title,date) values ('e4','2026-12-10')`);
 await db.exec('reset role;set role service_role');const o2=(await db.query(`select public.calemday_finik_order('${B}','calemday') as o`)).rows[0].o;await db.query(`select public.calemday_finik_settle('${o2.id}','tx-2',1194)`);
 p=await plan(B);assert.ok(new Date(p.valid_until)-first>170*864e5,'second half-year is added to the first');
 // Bundle for A also extends SuperTable and opens SuperTable payments for A only.
 await db.exec('reset role;set role service_role');const o3=(await db.query(`select public.calemday_finik_order('${A}','bundle') as o`)).rows[0].o;assert.equal(o3.amount,2300);
 await db.query(`select public.calemday_finik_settle('${o3.id}','tx-3',2300)`);
 assert.ok(new Date((await plan(A)).valid_until)-Date.now()>360*864e5,'bundle is a year');await db.exec('reset role;set role service_role');
 await db.exec('reset role');const st=(await db.query(`select paid,paid_until from st_private.accounts where owner='${A}'`)).rows[0];assert.equal(st.paid,true);assert.ok(st.paid_until-Date.now()>360*864e5,'SuperTable extended by a year');
 assert.equal((await plan(A)).plan,'bundle');assert.equal((await db.query('select calemday.has_bundle() as b')).rows[0].b,true);
 assert.deepEqual((await db.query('select calemday.supertable_debts() as d')).rows[0].d,[{name:'Кредит'}]);
 await as(db,B);assert.deepEqual((await db.query('select calemday.supertable_debts() as d')).rows[0].d,[]);
 await assert.rejects(db.query(`select public.calemday_finik_order('${B}','calemday')`));
 try{await db.exec(`update calemday.entitlements set plan='bundle'`);}catch{}assert.equal((await plan(B)).plan,'calemday','a user cannot upgrade themselves');
});

test('the owner account gets Calemday + SuperTable with no end date',async()=>{
 const db=new PGlite();const O='33333333-3333-3333-3333-333333333333';
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,deleted_at timestamptz);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;insert into auth.users values ('${O}','GrowFinansy@gmail.com',now(),null);
  create schema st_private;create table st_private.accounts(owner uuid primary key,paid boolean,paid_until timestamptz,access_notice_pending boolean);create table st_private.records(owner uuid,kind text,key text,rev int,data jsonb);create function st_private.regional_access_until(u uuid) returns timestamptz language sql as $f$ select null::timestamptz $f$;create function st_private.trial_until(u uuid) returns timestamptz language sql as $f$ select null::timestamptz $f$;`);
 for(const f of (await readdir(new URL('../supabase/migrations/',import.meta.url))).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL('../supabase/migrations/'+f,import.meta.url),'utf8'));
 await as(db,O);const p=(await db.query('select calemday.my_plan() as p')).rows[0].p;assert.equal(p.plan,'bundle');assert.equal(p.valid_until,null);
});

test('week marks and Someday belong to one account; marks follow their event',async()=>{
 const db=await database();const E='44444444-4444-4444-4444-444444444444';
 await as(db,A);await db.exec(`insert into calemday.events(id,title,date) values ('${E}','task','2026-12-10');insert into calemday.week_marks(event_id,day,done,task,position) values ('${E}','2026-12-10',true,true,1);insert into calemday.someday(title) values ('idea')`);
 await db.exec(`insert into calemday.week_marks(user_id,event_id,day,done) values ('${A}','${E}','2026-12-10',false) on conflict (user_id,event_id,day) do update set done=excluded.done`);
 assert.equal((await db.query('select done from calemday.week_marks')).rows[0].done,false);
 await as(db,B);for(const table of ['week_marks','someday'])assert.equal((await db.query(`select * from calemday.${table}`)).rows.length,0);
 await assert.rejects(db.exec(`insert into calemday.week_marks(event_id,day) values ('${E}','2026-12-10')`),'another account’s event');
 await assert.rejects(db.exec(`insert into calemday.someday(user_id,title) values ('${A}','bad')`));
 await db.exec('reset role;set role anon');await assert.rejects(db.query('select * from calemday.someday'));
 await as(db,A);await db.exec(`delete from calemday.events where id='${E}'`);assert.equal((await db.query('select * from calemday.week_marks')).rows.length,0);
 await db.close();
});

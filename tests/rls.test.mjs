import {test} from 'node:test';import assert from 'node:assert/strict';import {PGlite} from '@electric-sql/pglite';import {readFile,readdir} from 'node:fs/promises';
const A='11111111-1111-1111-1111-111111111111',B='22222222-2222-2222-2222-222222222222';
async function database(){
 const db=new PGlite();await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;insert into auth.users values ('${A}'),('${B}');`);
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

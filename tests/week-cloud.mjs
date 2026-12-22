// Week view with an account. Supabase is mocked in the browser: no request reaches the real project.
// 1) tables not created yet: marks stay on this device; 2) tables appear: marks move to the cloud; 3) failures are undone.
import {chromium} from '@playwright/test';import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
if(process.env.SUPABASE_JS)await page.route('https://cdn.jsdelivr.net/**',r=>r.fulfill({path:process.env.SUPABASE_JS,contentType:'text/javascript',headers:{'access-control-allow-origin':'*'}}));
const uid='00000000-0000-4000-8000-000000000001',user={id:uid,aud:'authenticated',role:'authenticated',email:'a@b.c',app_metadata:{},user_metadata:{},created_at:new Date().toISOString()};
await page.addInitScript(u=>{localStorage.setItem('calemday.lang','ru');localStorage.setItem('calemday.auth.v1',JSON.stringify({access_token:'x.y.z',token_type:'bearer',expires_in:36000,expires_at:Math.floor(Date.now()/1000)+36000,refresh_token:'r',user:u}));},user);
const db={events:new Map(),week_marks:new Map(),someday:new Map()},log=[];let ready=false,failEvents=false;
const id=(t,r)=>t==='week_marks'?r.event_id+r.day:r.id,json=(status,body)=>({status,contentType:'application/json',body:JSON.stringify(body)});
await page.route('**/auth/v1/**',r=>r.fulfill(json(200,user)));
await page.route('**/rest/v1/**',r=>{const q=r.request(),url=new URL(q.url()),t=url.pathname.split('/').pop(),m=q.method();
 if(url.pathname.includes('/rpc/'))return r.fulfill(json(200,t==='my_plan'?{plan:'calemday',valid_until:null}:[]));
 if(t!=='events'&&!ready)return r.fulfill(json(404,{code:'PGRST205',message:`Could not find the table 'calemday.${t}' in the schema cache`}));
 if(m==='GET')return r.fulfill(json(200,[...db[t].values()]));
 log.push(m+' '+t);if(t==='events'&&failEvents)return r.fulfill(json(500,{message:'boom'}));
 if(m==='POST'){for(const row of [].concat(JSON.parse(q.postData()))){assert.equal(row.user_id,uid);if(t==='week_marks')assert.ok(db.events.has(row.event_id),'a mark is saved after its event');db[t].set(id(t,row),row);}return r.fulfill({status:201,body:''});}
 if(m==='DELETE'){const v=k=>url.searchParams.get(k);for(const [k,row] of db[t])if((v('id')?.includes(row.id)??true)&&(!v('event_id')||v('event_id')==='eq.'+row.event_id)&&(!v('day')||v('day')==='eq.'+row.day))db[t].delete(k);return r.fulfill({status:204,body:''});}
 return r.fulfill(json(400,{}));});
const settled=()=>page.waitForTimeout(500),type=async(title,n=2)=>{await page.locator('.week-add input').nth(7*20+n).fill(title);await page.keyboard.press('Enter');await settled();};
await page.goto('http://127.0.0.1:4173/');await page.locator('#login-open.signed-in').waitFor();await page.locator('.toolbar [data-level=week]').click();await settled();
assert.ok(await page.locator('#week-note').isVisible());await page.locator('#someday-toggle').click();await type('Первое');await page.locator('#someday-form input').fill('Идея');await page.keyboard.press('Enter');await settled();
assert.equal(db.events.size,1);assert.equal(db.week_marks.size,0);
await page.locator('.todo',{hasText:'Первое'}).locator('.todo-check').click();await settled();await page.reload();await page.locator('.todo.done',{hasText:'Первое'}).waitFor();
ready=true;await page.reload();await page.locator('.todo.done',{hasText:'Первое'}).waitFor();await settled();
assert.ok(await page.locator('#week-note').isHidden());assert.equal([...db.week_marks.values()][0].done,true);assert.equal([...db.someday.values()][0].title,'Идея');assert.equal(await page.evaluate(u=>localStorage.getItem('calemday.week.v1.'+u),uid),null);
await type('Второе');assert.equal(db.events.size,2);assert.equal(db.week_marks.size,2);
await page.locator('#someday .todo-remove').click();await settled();assert.equal(db.someday.size,0);
failEvents=true;await type('Не сохранится');await page.waitForTimeout(500);failEvents=false;assert.equal(await page.locator('.todo',{hasText:'Не сохранится'}).count(),0,'a failed save does not stay on screen');assert.equal(db.events.size,2);
assert.deepEqual(errors,[]);console.log('PASS: account without week tables keeps marks locally, moves them to the cloud when tables appear, undoes failed saves');await browser.close();

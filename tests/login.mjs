// Sign-in page check. Supabase Auth is mocked: no request reaches the real project.
import {chromium} from '@playwright/test';import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:true});const page=await browser.newPage({viewport:{width:1280,height:800}});await page.addInitScript(()=>{try{sessionStorage.setItem('calemday.guest','1');localStorage.setItem('calemday.lang','ru');}catch{}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
let mode='bad',calls=0;
await page.route('**/auth/v1/**',route=>{calls++;const body=JSON.parse(route.request().postData()||'{}');
  if(mode==='bad')return route.fulfill({status:400,contentType:'application/json',body:JSON.stringify({error:'invalid_grant',error_description:'Invalid login credentials',code:'invalid_credentials',msg:'Invalid login credentials'})});
  const now=Math.floor(Date.now()/1000);return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({access_token:'test-access',token_type:'bearer',expires_in:3600,expires_at:now+3600,refresh_token:'test-refresh',user:{id:'00000000-0000-4000-8000-000000000001',aud:'authenticated',role:'authenticated',email:body.email,app_metadata:{},user_metadata:{},created_at:new Date().toISOString()}})});});
// In-memory stand-in for the calemday schema behind Supabase's Data API.
const cloud=new Map(),profiles=new Set();
let checkoutBody=null,serverPlan={plan:'free',valid_until:null};const ym=new Date().toISOString().slice(0,7);
const debts=[{name:'Интернет',type:'recurring',remindOnDueDate:true,schedule:{firstDate:ym+'-15',amount:900,intervalMonths:1},payments:[]},{name:'Торт на заказ',eventOnly:true,remindOnDueDate:true,schedule:{firstDate:ym+'-20',amount:0,intervalMonths:0},payments:[]}];
await page.route('**/functions/v1/calemday-checkout',route=>{const r=route.request();if(r.method()==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'}});assert.match(r.headers().authorization||'',/^Bearer test-access$/);checkoutBody=JSON.parse(r.postData());return route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({url:'http://127.0.0.1:4173/?finik=done#paid'})});});
await page.route('**/rest/v1/**',async route=>{const r=route.request(),url=new URL(r.url()),h=r.headers();
  profiles.add(h['accept-profile']||h['content-profile']);
  if(url.pathname.endsWith('/rpc/my_plan'))return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(serverPlan)});
  if(url.pathname.endsWith('/rpc/supertable_debts'))return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(serverPlan.plan==='bundle'?debts:[])});
  if(url.pathname.endsWith('/rpc/has_bundle'))return route.fulfill({status:200,contentType:'application/json',body:'true'});
  if(r.method()==='GET')return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify([...cloud.values()].map(e=>({...e,start_time:e.start_time?e.start_time+':00':null})))});
  if(r.method()==='POST'){const rows=[].concat(JSON.parse(r.postData()));for(const e of rows){assert.ok(e.user_id);cloud.set(e.id,e);}return route.fulfill({status:201,body:''});}
  if(r.method()==='DELETE'){cloud.delete(url.searchParams.get('id').slice(3));return route.fulfill({status:204,body:''});}
  return route.fulfill({status:400,body:'{}'});});
await page.goto('http://127.0.0.1:4173/');await page.locator('.month.selected').waitFor();
await page.evaluate(()=>localStorage.setItem('calemday.events.v1',JSON.stringify([{id:'aaaaaaaa-0000-4000-8000-000000000001',title:'С устройства',date:new Date().toISOString().slice(0,10),start_time:'09:30',end_time:null,repeat:'none',until:null,color:'amber',notes:''}])));await page.reload();await page.locator('.month.selected').waitFor();
await page.locator('#login-open').click();
assert.equal(new URL(page.url()).hash,'#login');assert.ok(await page.locator('#login-view').isVisible());assert.ok(!(await page.locator('header').isVisible()));
assert.equal(await page.evaluate(()=>document.activeElement.id),'login-email');
await page.waitForTimeout(500);await page.screenshot({path:'tests/login-desktop.png'});
await page.locator('#login-back').click();assert.equal(new URL(page.url()).hash,'');assert.ok(await page.locator('header').isVisible());assert.ok(!(await page.locator('#login-view').isVisible()));
await page.goto('http://127.0.0.1:4173/#login');await page.locator('#login-view').waitFor();
await page.keyboard.press('Escape');assert.ok(await page.locator('header').isVisible());
await page.locator('#login-open').click();
await page.locator('#login-password').fill('secret-123');await page.locator('.password-toggle').click();assert.equal(await page.locator('#login-password').getAttribute('type'),'text');await page.locator('.password-toggle').click();assert.equal(await page.locator('#login-password').getAttribute('type'),'password');
await page.locator('#login-submit').click();assert.equal(calls,0,'empty email must be blocked by the browser');
await page.locator('#login-email').fill('person@example.com');await page.locator('#login-submit').click();
await page.locator('#auth-error').filter({hasText:'Проверьте адрес почты и пароль.'}).waitFor();assert.ok(calls>=1);
mode='ok';await page.locator('#login-submit').click();
await page.locator('#login-open').filter({hasText:'Аккаунт'}).waitFor();assert.ok(await page.locator('#calendar-view').isVisible(),'after sign-in the calendar opens, not the account page');assert.ok(await page.locator('#account-view').isHidden());
await page.locator('#login-open').click();await page.locator('#account-view').waitFor({state:'visible'});assert.equal(await page.locator('#account-email').textContent(),'person@example.com');assert.equal(new URL(page.url()).hash,'');assert.equal(await page.locator('#login-open').textContent(),'Аккаунт');
assert.ok(await page.evaluate(()=>!!localStorage.getItem('calemday.auth.v1')));
await page.locator('#account-plan').filter({hasText:'Бесплатно'}).waitFor();
await page.locator('#import-local').filter({hasText:'(1)'}).click();await page.locator('#notice').filter({hasText:'Перенесено событий: 1'}).waitFor();assert.equal(cloud.size,1);assert.equal(await page.evaluate(()=>localStorage.getItem('calemday.events.v1')),null);
await page.locator('#month-menu-toggle').click();await page.locator('#board .tag').filter({hasText:'С устройства'}).click();await page.locator('[name=title]').fill('Из облака');await page.locator('#event-form [type=submit]').click();await page.waitForFunction(()=>!document.querySelector('#event-dialog').open);assert.equal([...cloud.values()][0].title,'Из облака');assert.equal(await page.locator('#board .tag').filter({hasText:'09:30'}).count(),1);
await page.locator('#board .tag').click();page.once('dialog',d=>d.accept());await page.locator('#delete-event').click();await page.waitForFunction(()=>!document.querySelector('#event-dialog').open);assert.equal(cloud.size,0);
// Plans and Finik payment from the account page.
await page.locator('#account-open').click();await page.locator('#plan-status').filter({hasText:'бесплатный'}).waitFor();
assert.equal(await page.locator('.tier').count(),3);assert.equal(await page.locator('.tier.mine h3').textContent(),'Бесплатно');assert.equal(await page.locator('#account-plan').textContent(),'Бесплатно');
await page.locator('#plan-panel').screenshot({path:'tests/plan-desktop.png'});
await Promise.all([page.waitForURL(/finik=done/),page.locator('[data-pay-plan="calemday"]').click()]);assert.deepEqual(checkoutBody,{plan:'calemday',lang:'ru'});
await page.locator('#account-view').waitFor({state:'visible'});await page.locator('#notice').filter({hasText:'Оплата обрабатывается'}).waitFor();assert.equal(new URL(page.url()).hash,'');
serverPlan={plan:'bundle',valid_until:'2027-06-13T00:00:00+00:00'};await page.locator('#notice').filter({hasText:'Тариф включён'}).waitFor({timeout:10000});
await page.locator('#plan-status').filter({hasText:'Calemday + SuperTable'}).waitFor();assert.match(await page.locator('#plan-status').textContent(),/13 июня 2027/);assert.equal(await page.locator('[data-pay-plan="calemday"]').count(),0,'no cheaper plan while the bundle is active');
assert.match(await page.locator('[data-pay-plan="bundle"]').textContent(),/Продлить на год/);assert.match(await page.locator('.tier.featured .tier-saving').textContent(),/Выгода 2\s087/);
// SuperTable orders and payments show up read-only in the calendar.
await page.locator('[data-tab="calendar"], #calendar-tab, footer a').first().click().catch(()=>{});await page.evaluate(()=>{document.querySelector('#account-view').hidden=true;document.querySelector('#calendar-view').hidden=false;document.body.classList.remove('account-open');});
await page.locator('#board .tag-st').filter({hasText:'Интернет'}).first().waitFor();assert.equal(await page.locator(`#board [data-date="${ym}-15"] .tag-st`).count(),1);assert.equal(await page.locator(`#board [data-date="${ym}-20"] .tag-st`).filter({hasText:'Торт на заказ'}).count(),1);
assert.equal(await page.locator(`#board [data-date="${ym}-15"] .tag-st`).getAttribute('href'),'https://supertable.day/');
assert.deepEqual([...profiles],['calemday']);assert.equal(await page.evaluate(()=>localStorage.getItem('super-table.auth.v1')),null);
await page.goto('http://127.0.0.1:4173/#login');await page.waitForFunction(()=>location.hash==='');assert.ok(!(await page.locator('#login-view').isVisible()));
await page.evaluate(()=>{localStorage.clear();});
await page.goto('about:blank');await page.setViewportSize({width:390,height:844});await page.goto('http://127.0.0.1:4173/#login');await page.locator('#login-view').waitFor();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.waitForTimeout(500);await page.screenshot({path:'tests/login-mobile.png'});
assert.deepEqual(errors,[]);console.log('PASS: #login page, back/Escape, password toggle, required email, wrong-password message, mocked SuperTable sign-in, plan, Finik checkout, local→cloud import, cloud edit/delete in schema calemday, separate session key, mobile');await browser.close();

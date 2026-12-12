import {chromium} from '@playwright/test';import assert from 'node:assert/strict';
const shots=process.env.SHOTS;const browser=await chromium.launch({channel:'chrome',headless:true});
async function open(lang,theme){const page=await browser.newPage({viewport:{width:1440,height:900}});await page.addInitScript(([lang,theme])=>{try{sessionStorage.setItem('calemday.guest','1');localStorage.setItem('calemday.plan','bundle');localStorage.setItem('calemday.lang',lang);localStorage.setItem('calemday.theme',theme);}catch{}},[lang,theme]);const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:4173/');await page.locator('.month.selected').waitFor();page.errors=errors;return page;}
// Fill one day, then add another event through the hover "+" button.
const page=await open('ru','calm');const d=new Date();d.setDate(15);const date=d.toISOString().slice(0,10);
await page.evaluate(date=>{localStorage.setItem('calemday.events.v1',JSON.stringify(Array.from({length:9},(_,i)=>({id:crypto.randomUUID(),title:'Длинная задача номер '+i,date,start_time:null,end_time:null,repeat:'none',until:null,notes:'',color:'blue'}))));},date);
await page.reload();await page.locator('.month.selected').waitFor();
const row=page.locator(`.month.selected [data-date="${date}"]`);await row.hover();const plus=row.locator('.day-add');await page.waitForTimeout(250);
assert.equal(await plus.evaluate(b=>getComputedStyle(b).opacity),'1');const quiet=page.locator('.month.selected [data-date]:not(.full)').nth(2);await quiet.hover();await page.waitForTimeout(250);assert.equal(await quiet.locator('.day-add').evaluate(b=>getComputedStyle(b).opacity),'0');await row.hover();await page.waitForTimeout(250);
if(shots)await page.screenshot({path:shots+'/plus.png',clip:await row.boundingBox().then(b=>({x:b.x-20,y:b.y-30,width:b.width+40,height:b.height+60}))});
await plus.click();await page.locator('#event-dialog[open]').waitFor();
assert.equal(await page.locator('#event-form [name=id]').inputValue(),'');assert.equal(await page.locator('#event-form [name=date]').inputValue(),date);
assert.ok(await page.locator('#all-day').isChecked());assert.ok(await page.locator('[name=start_time]').isDisabled());
await page.locator('[name=title]').fill('Новое через плюс');await page.locator('.switch').click();assert.ok(!(await page.locator('[name=start_time]').isDisabled()));
await page.locator('#time-pop').waitFor();assert.ok(/^\d\d:\d\d$/.test(await page.locator('[name=start_time]').inputValue()));
const wheel=async(w,v)=>{await page.locator(`[data-wheel=${w}] .wheel-item`,{hasText:new RegExp('^'+v+'$')}).click();await page.waitForTimeout(1300);};
await wheel('h','10');await wheel('m','30');assert.equal(await page.locator('[name=start_time]').inputValue(),'10:30');assert.equal(await page.locator('[name=end_time]').inputValue(),'11:30');
const hb=await page.locator('[data-wheel=h]').boundingBox();await page.mouse.move(hb.x+hb.width/2,hb.y+hb.height/2);await page.mouse.wheel(0,40);await page.waitForTimeout(900);assert.equal(await page.locator('[name=start_time]').inputValue(),'11:30');assert.equal(await page.locator('[name=end_time]').inputValue(),'12:30');
await page.mouse.move(hb.x+hb.width/2,hb.y+hb.height/2);await page.mouse.down();await page.mouse.move(hb.x+hb.width/2,hb.y+hb.height/2+40,{steps:5});await page.mouse.up();await page.waitForTimeout(900);assert.equal(await page.locator('[name=start_time]').inputValue(),'10:30');
if(shots)await page.locator('#event-dialog').screenshot({path:shots+'/wheel-calm.png'});
await page.locator('[data-time-for=end_time]').click();await page.locator('#time-presets button',{hasText:'+2 ч'}).click();assert.equal(await page.locator('[name=end_time]').inputValue(),'12:30');await page.locator('#time-done').click();assert.ok(await page.locator('#time-pop').isHidden());await page.locator('.segmented span',{hasText:'Каждую неделю'}).click();assert.ok(await page.locator('#until-field').isVisible());
await page.locator('[data-quick-date="1"]').click();const tm=new Date();tm.setDate(tm.getDate()+1);const tmk=`${tm.getFullYear()}-${String(tm.getMonth()+1).padStart(2,'0')}-${String(tm.getDate()).padStart(2,'0')}`;assert.equal(await page.locator('[name=date]').inputValue(),tmk);
await page.locator('[data-date-for=date]').click();await page.locator('#date-pop').waitFor();if(shots)await page.locator('#event-dialog').screenshot({path:shots+'/datepick-calm.png'});
const dd=new Date(date+'T12:00');const cur=new Date(tmk+'T12:00');const diff=(dd.getFullYear()-cur.getFullYear())*12+dd.getMonth()-cur.getMonth();for(let i=0;i<Math.abs(diff);i++)await page.locator(diff>0?'[data-cal-next]':'[data-cal-prev]').click();
await page.locator(`#date-pop-grid [data-day="${date}"]`).click();assert.ok(await page.locator('#date-pop').isHidden());assert.equal(await page.locator('[name=date]').inputValue(),date);if(shots)await page.locator('#event-dialog').screenshot({path:shots+'/dialog-calm.png'});
await page.locator('#event-form [type=submit]').click();await page.waitForFunction(()=>!document.querySelector('#event-dialog').open);
const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('calemday.events.v1')).find(e=>e.title==='Новое через плюс'));
assert.equal(saved.repeat,'weekly');assert.equal(saved.start_time,'10:30');assert.equal(saved.end_time,'12:30');assert.equal(saved.date,date);
// Edit it back to all day: times are cleared.
await page.evaluate(id=>document.querySelector(`[data-event="${id}"]`)?.click(),saved.id);await page.locator('#event-dialog[open]').waitFor();
assert.ok(!(await page.locator('#all-day').isChecked()));assert.equal(await page.locator('#event-form').evaluate(f=>f.elements.repeat.value),'weekly');
await page.locator('.switch').click();await page.locator('#event-form [type=submit]').click();await page.waitForFunction(()=>!document.querySelector('#event-dialog').open);
assert.equal(await page.evaluate(id=>JSON.parse(localStorage.getItem('calemday.events.v1')).find(e=>e.id===id).start_time,saved.id),null);
// Profile page.
await page.locator('#account-open').click();await page.locator('#account-view').waitFor({state:'visible'});
assert.equal(await page.locator('#stat-total').textContent(),'10');assert.equal(await page.locator('#stat-repeat').textContent(),'1');assert.equal(await page.locator('#profile-name').textContent(),'Гость');
await page.locator('#display-name').fill('Жану Мукаш');await page.locator('#save-name').click();assert.equal(await page.locator('#profile-avatar').textContent(),'ЖМ');
if(shots)await page.screenshot({path:shots+'/account-calm.png',fullPage:true});
assert.deepEqual(page.errors,[]);await page.close();
// Every theme in English: no Cyrillic left in the dialog or the profile.
for(const theme of ['calm','green','light','dark']){const p=await open('en',theme);await p.locator('.month.selected [data-date]').nth(3).click();await p.locator('#event-dialog[open]').waitFor();
 await p.locator('.switch').click();await p.locator('#time-pop').waitFor();await p.waitForTimeout(300);const dlg=await p.locator('#event-dialog').innerText();assert.ok(!/[а-яё]/i.test(dlg),theme+' dialog: '+dlg);if(shots)await p.locator('#event-dialog').screenshot({path:`${shots}/dialog-${theme}-en.png`});
 await p.locator('#event-dialog [data-close]').click();await p.locator('#account-open').click();await p.locator('#account-view').waitFor({state:'visible'});const acc=await p.locator('#account-view').innerText();assert.ok(!/[а-яё]/i.test(acc),theme+' account: '+acc);
 if(shots)await p.screenshot({path:`${shots}/account-${theme}-en.png`,fullPage:true});assert.deepEqual(p.errors,[]);await p.close();}
// Mobile sheet.
const m=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});await m.addInitScript(()=>{try{sessionStorage.setItem('calemday.guest','1');localStorage.setItem('calemday.plan','bundle');localStorage.setItem('calemday.lang','ru');}catch{}});await m.goto('http://127.0.0.1:4173/');await m.locator('.month.selected').waitFor();
await m.locator('.month.selected [data-date]').nth(4).tap();await m.locator('#event-dialog[open]').waitFor();assert.ok(await m.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));if(shots)await m.screenshot({path:shots+'/dialog-mobile.png'});
await m.locator('#event-dialog [data-close]').click();await m.locator('#account-open').click();await m.locator('#account-view').waitFor({state:'visible'});if(shots)await m.screenshot({path:shots+'/account-mobile.png'});
await browser.close();console.log('ui PASS');

import {chromium} from '@playwright/test';import assert from 'node:assert/strict';
const shots=process.env.SHOTS;const browser=await chromium.launch({channel:'chrome',headless:true});
const ics=['BEGIN:VCALENDAR','BEGIN:VEVENT','UID:x1','DTSTART;VALUE=DATE:20261224','SUMMARY:Рождество','END:VEVENT','BEGIN:VEVENT','UID:x2','DTSTART:20261218T090000','DTEND:20261218T100000','SUMMARY:Планёрка','RRULE:FREQ=WEEKLY','END:VEVENT','BEGIN:VEVENT','UID:x3','DTSTART:20261219T150000','SUMMARY:Уже есть','END:VEVENT','END:VCALENDAR'].join('\r\n');
for(const lang of ['ru','en']){
const page=await browser.newPage({viewport:{width:1280,height:900}});await page.addInitScript(l=>{try{sessionStorage.setItem('calemday.guest','1');localStorage.setItem('calemday.plan','bundle');localStorage.setItem('calemday.lang',l);}catch{}},lang);
const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:4173/');await page.locator('.month.selected').waitFor();
await page.evaluate(()=>localStorage.setItem('calemday.events.v1',JSON.stringify([{id:crypto.randomUUID(),title:'Уже есть',date:'2026-12-19',start_time:'15:00',end_time:null,repeat:'none',until:null,notes:'',color:'blue'}])));await page.reload();await page.locator('.month.selected').waitFor();
await page.locator('#account-open').click();await page.locator('#account-view').waitFor({state:'visible'});
if(lang==='en'){const txt=await page.locator('#account-view').innerText();assert.ok(!/[а-яё]/i.test(txt),txt);}
await page.locator('#ics-file').setInputFiles({name:'calendar.ics',mimeType:'text/calendar',buffer:Buffer.from(ics)});
await page.locator('#import-dialog[open]').waitFor();
assert.equal(await page.locator('#import-new').textContent(),'2');assert.equal(await page.locator('#import-dupes').textContent(),'1');
if(lang==='en'){const txt=await page.locator('#import-dialog').innerText();assert.ok(!/[а-яё]/i.test(txt.replace(/Рождество|Планёрка/g,'')),txt);}
if(shots)await page.locator('#import-dialog').screenshot({path:`${shots}/import-${lang}.png`});
await page.locator('#import-confirm').click();await page.waitForFunction(()=>!document.querySelector('#import-dialog').open);
const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('calemday.events.v1')));assert.equal(saved.length,3);assert.equal(saved.find(e=>e.title==='Планёрка').repeat,'weekly');
assert.equal(await page.locator('#stat-total').textContent(),'3');
if(shots&&lang==='ru')await page.screenshot({path:`${shots}/account-import.png`,fullPage:true});
assert.deepEqual(errors,[]);await page.close();}
await browser.close();console.log('import PASS');

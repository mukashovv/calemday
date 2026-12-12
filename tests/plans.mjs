// What each plan opens in the calendar (local test mode; the server enforces the daily limit too).
import {chromium} from '@playwright/test';import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:true});const errors=[];
async function open(plan){const page=await browser.newPage({viewport:{width:1440,height:900}});page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(p=>{try{sessionStorage.setItem('calemday.guest','1');localStorage.setItem('calemday.lang','ru');if(!sessionStorage.getItem('seeded')){localStorage.setItem('calemday.plan',p);sessionStorage.setItem('seeded','1');}}catch{}},plan);
 await page.goto('http://127.0.0.1:4173/');await page.locator('.month.selected').waitFor();return page;}
const day=new Date().toISOString().slice(0,10);
// Free: 3 events a day, then the offer; year view blurred with an offer; no 6-year switch.
let page=await open('free');
assert.ok(await page.locator('[data-view-switch] [data-level="years"]').isHidden());
for(let i=1;i<=4;i++){await page.locator(`#board [data-date="${day}"]`).click({position:{x:5,y:5}});await page.locator('[name=title]').fill('Дело '+i);await page.locator('#event-form [type=submit]').click();if(i<4)await page.waitForFunction(()=>!document.querySelector('#event-dialog').open);}
await page.locator('#upsell-dialog[open]').waitFor();assert.match(await page.locator('.upsell-reason').textContent(),/до 3 дел/);
await page.screenshot({path:'tests/plan-day-limit.png'});await page.locator('[data-upsell-close]').click();await page.locator('#event-dialog [data-close]').first().click();
assert.equal(await page.locator(`#board [data-date="${day}"] .tag`).count(),3);
await page.locator('[data-view-switch] [data-level="year"]').click();await page.locator('#zoom-view[data-locked] .zoom-lock .upsell-card').waitFor();await page.waitForTimeout(600);
assert.match(await page.locator('.zoom-lock h2').textContent(),/^Calemday$/);await page.screenshot({path:'tests/plan-year-locked.png'});
await page.locator('#zoom-view .year-month').first().click({force:true}).catch(()=>{});assert.equal(await page.evaluate(()=>document.body.dataset.zoom),'year','blurred months do not open');
await page.locator('.zoom-lock [data-upsell-close]').click();await page.waitForFunction(()=>document.body.dataset.zoom==='month');
// Calemday: no limit, year open, 6 years blurred with the bundle offer.
page=await open('calemday');
await page.locator('[data-view-switch] [data-level="year"]').click();await page.waitForTimeout(600);assert.ok(!(await page.locator('#zoom-view').getAttribute('data-locked')===''));
await page.locator('[data-view-switch] [data-level="years"]').click();await page.locator('#zoom-view[data-locked] .zoom-lock h2').filter({hasText:'SuperTable'}).waitFor();
// Bundle: everything open.
page=await open('bundle');await page.locator('[data-view-switch] [data-level="years"]').click();await page.waitForTimeout(700);assert.equal(await page.locator('#zoom-view[data-locked]').count(),0);
assert.deepEqual(errors,[]);console.log('PASS: free 3-a-day limit + offer, free year blurred with offer and no 6-year switch, Calemday year open and 6 years offered, bundle all open');await browser.close();

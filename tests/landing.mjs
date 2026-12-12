// Landing page for signed-out visitors: hero, sign-in, guest mode, sections, mobile.
import {chromium} from '@playwright/test';import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:true});const page=await browser.newPage({viewport:{width:1440,height:900}});await page.addInitScript(()=>{try{localStorage.setItem('calemday.lang','ru');}catch{}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.route('**/auth/v1/**',r=>r.abort());await page.route('**/rest/v1/**',r=>r.abort());
await page.goto('http://127.0.0.1:4173/');await page.locator('#landing-view').waitFor();
assert.ok(!(await page.locator('header').isVisible()));assert.ok(await page.locator('.landing-hero h1').isVisible());
assert.ok(await page.locator('.landing-demo img').evaluate(i=>i.complete&&i.naturalWidth>0),'demo image loads');
const hero=await page.locator('.landing-hero h1').boundingBox(),demo=await page.locator('.landing-demo').boundingBox();assert.ok(hero.y+hero.height<demo.y,'headline above preview');assert.ok(Math.abs((hero.x+hero.width/2)-720)<4,'headline centred');
await page.waitForTimeout(300);await page.screenshot({path:'tests/landing-desktop.png'});await page.screenshot({path:'tests/landing-full.png',fullPage:true});
await page.locator('.landing-hero [data-login]').click();await page.locator('#login-view').waitFor();assert.ok(!(await page.locator('#landing-view').isVisible()));
await page.locator('#login-back').click();await page.locator('#landing-view').waitFor();
await page.locator('.landing-nav a[href="#plans"]').click();assert.ok(await page.locator('#plans').isVisible());
await page.locator('#plans .plan-featured .plan-cta').click();await page.locator('#login-view').waitFor();await page.keyboard.press('Escape');await page.locator('#landing-view').waitFor();
assert.equal(await page.locator('[data-guest]').count(),0,'no try-without-login button');await page.evaluate(()=>(sessionStorage.setItem('calemday.guest','1'),localStorage.setItem('calemday.plan','bundle')));await page.reload();await page.locator('.month.selected').waitFor();assert.ok(await page.locator('header').isVisible());assert.ok(!(await page.locator('#landing-view').isVisible()));
assert.ok(await page.evaluate(()=>{const b=document.querySelector('#board'),m=document.querySelector('.month.selected').getBoundingClientRect();return m.left>=0&&m.right<=b.clientWidth+1;}),'current month in view');
await page.reload();await page.locator('.month.selected').waitFor();assert.ok(!(await page.locator('#landing-view').isVisible()),'guest stays in calendar for this tab');
const mobile=await browser.newPage({viewport:{width:390,height:844}});await mobile.addInitScript(()=>{try{localStorage.setItem('calemday.lang','ru');}catch{}});await mobile.route('**/auth/v1/**',r=>r.abort());await mobile.goto('http://127.0.0.1:4173/');await mobile.locator('#landing-view').waitFor();assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await mobile.waitForTimeout(300);await mobile.screenshot({path:'tests/landing-mobile.png',fullPage:true});

// Theme picker: themes by plan, choice remembered; language switch to English and back.
const tp=await browser.newPage({viewport:{width:1440,height:900}});await tp.route('**/auth/v1/**',r=>r.abort());tp.on('pageerror',e=>errors.push(e.message));
await tp.addInitScript(()=>{try{if(!localStorage.getItem('calemday.lang'))localStorage.setItem('calemday.lang','ru');}catch{}});
await tp.goto('http://127.0.0.1:4173/');await tp.locator('#landing-view').waitFor();
assert.equal(await tp.locator('.landing-foot .theme-dot').count(),8);assert.equal(await tp.evaluate(()=>document.documentElement.dataset.theme),'calm');
assert.match(await tp.locator('.landing-foot .theme-picker-label').textContent(),/Выбрать тему/);
// Free visitors: 2 themes; a locked theme opens the offer card instead.
assert.equal(await tp.locator('.landing-foot .theme-dot.locked').count(),6);
await tp.locator('.landing-foot [data-theme-choice="dark"]').click();await tp.locator('#upsell-dialog[open]').waitFor();assert.match(await tp.locator('#upsell-title').textContent(),/^Calemday$/);assert.equal(await tp.evaluate(()=>document.documentElement.dataset.theme),'calm');await tp.locator('[data-upsell-close]').click();
await tp.locator('.landing-foot [data-theme-choice="light"]').click();assert.equal(await tp.evaluate(()=>document.documentElement.dataset.theme),'light');
await tp.locator('.landing-foot [data-theme-choice="aurora"]').click();assert.match(await tp.locator('#upsell-title').textContent(),/SuperTable/);await tp.keyboard.press('Escape');
// Calemday + SuperTable: all 8 themes.
await tp.evaluate(()=>localStorage.setItem('calemday.plan','bundle'));await tp.reload();await tp.locator('#landing-view').waitFor();assert.equal(await tp.locator('.landing-foot .theme-dot.locked').count(),0);
for(const name of ['dark','light','green','cloud','matcha','glacier','aurora','calm']){await tp.locator(`.landing-foot [data-theme-choice="${name}"]`).click();assert.equal(await tp.evaluate(()=>document.documentElement.dataset.theme),name);await tp.waitForTimeout(200);await tp.screenshot({path:`tests/theme-${name}.png`});}
await tp.locator('.landing-foot [data-theme-choice="dark"]').click();await tp.reload();await tp.locator('#landing-view').waitFor();assert.equal(await tp.evaluate(()=>document.documentElement.dataset.theme),'dark','theme remembered');
await tp.evaluate(()=>localStorage.setItem('calemday.plan','free'));await tp.reload();await tp.locator('#landing-view').waitFor();assert.equal(await tp.evaluate(()=>document.documentElement.dataset.theme),'calm','locked theme falls back to calm');assert.equal(await tp.evaluate(()=>localStorage.getItem('calemday.theme')),'dark','choice kept for later');
await tp.evaluate(()=>localStorage.setItem('calemday.plan','bundle'));await tp.reload();await tp.locator('#landing-view').waitFor();
assert.ok(await tp.evaluate(()=>document.getElementById('theme-calm').disabled===false&&document.getElementById('theme-dark').disabled===false&&document.getElementById('theme-light').disabled===true));
await Promise.all([tp.waitForEvent('load'),tp.locator('.landing-nav [data-lang-toggle]').click()]);await tp.waitForFunction(()=>document.documentElement.lang==='en'&&!document.querySelector('#landing-view').hidden);
assert.match(await tp.locator('.landing-hero h1').textContent(),/Plan your days with color and clarity/);assert.equal(await tp.evaluate(()=>document.documentElement.lang),'en');assert.match(await tp.locator('.landing-foot .theme-picker-label').textContent(),/Choose your theme/);
await tp.screenshot({path:'tests/landing-en-dark.png'});
await tp.evaluate(()=>(sessionStorage.setItem('calemday.guest','1'),localStorage.setItem('calemday.plan','bundle')));await tp.reload();await tp.locator('.month.selected').waitFor();assert.match(await tp.locator('.month.selected h2').textContent(),/^(January|February|March|April|May|June|July|August|September|October|November|December)/);assert.equal(await tp.locator('#login-open').textContent(),'Sign in');
await tp.screenshot({path:'tests/calendar-en-dark.png'});
const cyr=await tp.evaluate(()=>[...document.querySelectorAll('header,main,footer')].map(e=>e.innerText).join(' ').match(/[А-Яа-яЁё]+/g));assert.equal(cyr,null,'no Russian left in the English calendar: '+cyr);
await Promise.all([tp.waitForEvent('load'),tp.locator('header [data-lang-toggle]').click()]);await tp.waitForFunction(()=>document.documentElement.lang==='ru');await tp.locator('.month.selected').waitFor();assert.equal(await tp.locator('#login-open').textContent(),'Войти');
await tp.evaluate(()=>localStorage.removeItem('calemday.theme'));
assert.deepEqual(errors,[]);console.log('PASS: four themes remembered, RU/EN switch; landing for signed-out visitors, centred headline above preview, sign-in and back, plans anchor, test-only local mode, no guest button, mobile');await browser.close();

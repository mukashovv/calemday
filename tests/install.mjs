// Installable app: manifest and icons, service worker, install item and card (Chrome prompt and iPhone steps).
import {chromium} from '@playwright/test';import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:true});const errors=[];
const ctx=await browser.newContext({viewport:{width:1280,height:800}});const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
await page.addInitScript(()=>{try{sessionStorage.setItem('calemday.guest','1');localStorage.setItem('calemday.lang','ru');}catch{}});
await page.goto('http://127.0.0.1:4173/');await page.locator('.month.selected').waitFor();
const manifest=await page.evaluate(async()=>{const href=document.querySelector('link[rel=manifest]').href;const m=await (await fetch(href)).json();const ok=[];for(const i of m.icons)ok.push((await fetch(new URL(i.src,href))).ok);ok.push((await fetch(document.querySelector('link[rel=apple-touch-icon]').href)).ok);return {m,ok};});
assert.equal(manifest.m.display,'standalone');assert.ok(manifest.m.icons.some(i=>i.purpose==='maskable'));assert.ok(manifest.ok.every(Boolean),'all icons load');
await page.waitForFunction(async()=>!!(await navigator.serviceWorker.getRegistration()),null,{timeout:10000});
// Chrome-style install prompt.
await page.evaluate(()=>{const e=new Event('beforeinstallprompt');e.prompt=()=>{window.__prompted=true;};e.userChoice=Promise.resolve({outcome:'accepted'});dispatchEvent(e);});
await page.locator('#account-open').click();await page.locator('[data-install-item]').waitFor();await page.locator('[data-install-item] [data-install]').click();
assert.equal(await page.evaluate(()=>window.__prompted),true);
// iPhone: no prompt event, so the steps are shown.
const phone=await browser.newContext({viewport:{width:390,height:844},userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',isMobile:true,hasTouch:true});
const ip=await phone.newPage();ip.on('pageerror',e=>errors.push(e.message));await ip.addInitScript(()=>{try{sessionStorage.setItem('calemday.guest','1');localStorage.setItem('calemday.lang','ru');}catch{}});
await ip.goto('http://127.0.0.1:4173/');await ip.locator('.month.selected').waitFor();
await ip.evaluate(()=>document.querySelector('[data-install]').click());await ip.locator('#install-card').waitFor();assert.match(await ip.locator('#install-card').textContent(),/На экран «Домой»/);
await ip.screenshot({path:'tests/install-iphone.png'});await ip.locator('[data-install-close]').click();assert.ok(await ip.locator('#install-card').isHidden());
assert.ok(await ip.evaluate(()=>Number(localStorage.getItem('calemday.install.dismissed'))>0),'"Не сейчас" is remembered');
assert.deepEqual(errors,[]);console.log('PASS: manifest + icons + apple-touch-icon, service worker, install via browser prompt from the account page, iPhone Add to Home Screen steps, dismiss remembered');await browser.close();

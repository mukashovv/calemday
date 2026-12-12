// Phone header after sign-in: search behind an icon between the language switch and the profile icon.
import {chromium} from '@playwright/test';import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:true});const errors=[];
const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2});page.on('pageerror',e=>errors.push(e.message));
await page.addInitScript(()=>{try{localStorage.setItem('calemday.lang','ru');}catch{}});
await page.route('**/auth/v1/**',route=>{const now=Math.floor(Date.now()/1000);return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({access_token:'t',token_type:'bearer',expires_in:3600,expires_at:now+3600,refresh_token:'r',user:{id:'00000000-0000-4000-8000-000000000001',aud:'authenticated',role:'authenticated',email:'me@example.com',app_metadata:{},user_metadata:{},created_at:new Date().toISOString()}})});});
await page.route('**/rest/v1/**',route=>{const u=new URL(route.request().url());if(u.pathname.endsWith('/rpc/my_plan'))return route.fulfill({status:200,contentType:'application/json',body:'{"plan":"bundle","valid_until":null}'});return route.fulfill({status:200,contentType:'application/json',body:'[]'});});
await page.goto('http://127.0.0.1:4173/#login');await page.locator('#login-view').waitFor();
await page.locator('#login-email').fill('me@example.com');await page.locator('#login-password').fill('x-123456');await page.locator('#login-submit').click();
await page.locator('#login-open.signed-in').waitFor();assert.ok(await page.locator('#calendar-view').isVisible(),'calendar opens after sign-in');
assert.ok(await page.locator('#global-search').isHidden(),'search hidden behind the icon');assert.ok(await page.locator('#login-open .profile-icon').isVisible());assert.ok(await page.locator('#login-open .label').isHidden());
const x=sel=>page.locator(sel).evaluate(e=>e.getBoundingClientRect().left);assert.ok(await x('header [data-lang-toggle]')<await x('#search-toggle')&&await x('#search-toggle')<await x('#login-open'),'EN, search, profile in this order');
await page.waitForTimeout(300);await page.screenshot({path:'tests/mobile-header.png',clip:{x:0,y:0,width:390,height:140}});
await page.locator('#search-toggle').click();await page.locator('#global-search').waitFor();assert.equal(await page.evaluate(()=>document.activeElement.id),'global-search');
await page.locator('#global-search').fill('дек');await page.locator('#search-results').waitFor();await page.waitForTimeout(250);await page.screenshot({path:'tests/mobile-search.png',clip:{x:0,y:0,width:390,height:300}});
await page.keyboard.press('Escape');await page.keyboard.press('Escape');assert.ok(await page.locator('#global-search').isHidden());
await page.locator('#login-open').click();await page.locator('#account-view').waitFor();
assert.deepEqual(errors,[]);console.log('PASS: phone header: calendar after sign-in, search icon between EN and profile icon, search opens focused and closes on Escape, profile icon opens account');await browser.close();

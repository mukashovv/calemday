import {chromium} from '@playwright/test';import assert from 'node:assert/strict';
const shots=process.env.SHOTS;const browser=await chromium.launch({channel:'chrome',headless:true});
for(const [theme,lang] of [['calm','ru'],['dark','en'],['green','ru'],['light','en']]){
const page=await browser.newPage({viewport:{width:1440,height:900}});await page.addInitScript(([th,l])=>{try{sessionStorage.setItem('calemday.guest','1');localStorage.setItem('calemday.plan','bundle');localStorage.setItem('calemday.lang',l);localStorage.setItem('calemday.theme',th);}catch{}},[theme,lang]);
const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:4173/');await page.locator('.month.selected').waitFor();
const now=new Date(),y=now.getFullYear();
// Trackpad pinch-in arrives as ctrl+wheel with positive deltaY.
const pinch=async dy=>{await page.mouse.move(700,500);await page.keyboard.down('Control');for(let i=0;i<6;i++)await page.mouse.wheel(0,dy);await page.keyboard.up('Control');await page.waitForTimeout(800);};
const sw0=await page.locator('.toolbar .view-switch').boundingBox();await pinch(15);assert.equal(await page.locator('body').getAttribute('data-zoom'),'year');assert.ok(await page.locator('.toolbar').isVisible());assert.deepEqual(await page.locator('.toolbar .view-switch').boundingBox(),sw0);assert.ok((await page.locator('#zoom-view').boundingBox()).y>=(await page.locator('.toolbar').boundingBox()).y+(await page.locator('.toolbar').boundingBox()).height-1);assert.equal(await page.locator('#zoom-title').textContent(),String(y));assert.equal(await page.locator('#year-layer .mini-month').count(),12);assert.equal(await page.locator('#year-layer .mini-day.today').count()>=1,true);
if(shots)await page.screenshot({path:`${shots}/year-${theme}.png`});
await pinch(15);assert.equal(await page.locator('body').getAttribute('data-zoom'),'years');assert.equal(await page.locator('.year-card').count(),6);assert.ok(await page.locator('#years-layer *').count()<40);assert.deepEqual(await page.locator('.toolbar .view-switch').boundingBox(),sw0);
if(shots)await page.screenshot({path:`${shots}/years-${theme}.png`});
await page.locator(`[data-go-year="${y+1}"]`).click();await page.waitForTimeout(700);assert.equal(await page.locator('#zoom-title').textContent(),String(y+1));
const day=`${y+1}-03-17`;await page.locator(`#year-layer [data-mini="${y+1}-2"] [data-day="${day}"]`).first().click();await page.waitForTimeout(800);
assert.equal(await page.locator('body').getAttribute('data-zoom'),'month');assert.ok(await page.locator('#zoom-view').isHidden());
assert.ok(await page.locator(`.month.selected [data-date="${day}"]`).count());
const sel=await page.locator('.month.selected').boundingBox(),board=await page.locator('#board').boundingBox();assert.ok(Math.abs(sel.x+sel.width/2-(board.x+44+(board.width-44)/2))<4,'month centered');
// Buttons for mouse users, pinch-out goes back.
await page.locator('.toolbar [data-level=years]').click();await page.waitForTimeout(700);assert.equal(await page.locator('body').getAttribute('data-zoom'),'years');
await pinch(-15);assert.equal(await page.locator('body').getAttribute('data-zoom'),'year');await pinch(-15);assert.equal(await page.locator('body').getAttribute('data-zoom'),'month');
if(lang==='en'){await page.locator('.toolbar [data-level=year]').click();await page.waitForTimeout(700);const txt=await page.locator('#zoom-view').innerText();assert.ok(!/[а-яё]/i.test(txt),txt.slice(0,200));await page.keyboard.press('Escape');await page.waitForTimeout(700);assert.equal(await page.locator('body').getAttribute('data-zoom'),'month');}
assert.deepEqual(errors,[]);await page.close();}
// Phone: two-finger pinch via touch events.
const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});const m=await ctx.newPage();await m.addInitScript(()=>{try{sessionStorage.setItem('calemday.guest','1');localStorage.setItem('calemday.plan','bundle');localStorage.setItem('calemday.lang','ru');}catch{}});await m.goto('http://127.0.0.1:4173/');await m.locator('.month.selected').waitFor();
const cdp=await ctx.newCDPSession(m);const touch=async(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y],i)=>({x,y,id:i}))});
const pinchTouch=async(from,to)=>{await touch('touchStart',[[195-from,420],[195+from,420]]);for(let s=1;s<=6;s++){const d=from+(to-from)*s/6;await touch('touchMove',[[195-d,420],[195+d,420]]);}await touch('touchEnd',[]);await m.waitForTimeout(800);};
await pinchTouch(120,40);assert.equal(await m.locator('body').getAttribute('data-zoom'),'year');if(shots)await m.screenshot({path:shots+'/year-mobile.png'});
await pinchTouch(120,40);assert.equal(await m.locator('body').getAttribute('data-zoom'),'years');if(shots)await m.screenshot({path:shots+'/years-mobile.png'});
await pinchTouch(40,130);assert.equal(await m.locator('body').getAttribute('data-zoom'),'year');
await browser.close();console.log('zoom PASS');

// Week view: adding, ticking, dragging, Someday, moving unfinished tasks on, minimal-mode curtains, phone.
import {chromium} from '@playwright/test';import assert from 'node:assert/strict';
const shots=process.env.SHOTS;const browser=await chromium.launch({channel:'chrome',headless:true});const errors=[];
const pad=n=>String(n).padStart(2,'0'),k=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`,now=new Date();now.setHours(12);
const plus=(day,n)=>{const [y,m,d]=day.split('-').map(Number);return k(new Date(y,m-1,d+n,12));};
const today=k(now),monday=plus(today,-((now.getDay()+6)%7)),other=today===monday?plus(monday,1):monday;
async function open({theme='calm',lang='ru',plan='bundle',events=[],marks=[],size={width:1440,height:900},...rest}={}){
 const ctx=await browser.newContext({viewport:size,...rest}),page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(([th,l,p,ev,mk])=>{if(sessionStorage.getItem('seeded'))return;sessionStorage.setItem('seeded','1');sessionStorage.setItem('calemday.guest','1');localStorage.setItem('calemday.theme',th);localStorage.setItem('calemday.lang',l);localStorage.setItem('calemday.plan',p);localStorage.setItem('calemday.events.v1',JSON.stringify(ev));localStorage.setItem('calemday.week.v1',JSON.stringify({marks:mk,someday:[]}));},[theme,lang,plan,events,marks]);
 await page.goto('http://127.0.0.1:4173/');await page.locator('.month.selected').waitFor();return page;}
const ev=(id,title,date,x={})=>({id,title,date,start_time:null,end_time:null,repeat:'none',until:null,color:'blue',notes:'',...x});
const col=(page,day)=>page.locator(`[data-week-date="${day}"]`),titles=(page,day)=>col(page,day).locator('.todo-text').allInnerTexts();
const stored=page=>page.evaluate(()=>({events:JSON.parse(localStorage.getItem('calemday.events.v1')),week:JSON.parse(localStorage.getItem('calemday.week.v1'))}));
const toWeek=async page=>{await page.locator('.toolbar [data-level=week]').click();await page.waitForFunction(()=>document.body.dataset.zoom==='week');await page.waitForTimeout(400);};
const drag=async(page,from,to,dy=0)=>{const a=await from.boundingBox(),b=await to.boundingBox();await page.mouse.move(a.x+40,a.y+12);await page.mouse.down();await page.mouse.move(a.x+55,a.y+20,{steps:3});await page.mouse.move(b.x+b.width/2,b.y+b.height/2+dy,{steps:8});await page.mouse.up();await page.waitForTimeout(80);};
const seed=[ev('m1','Встреча с командой',today,{start_time:'10:30'}),ev('r1','Зарядка',plus(monday,-14),{repeat:'daily'}),ev('old','Старое событие',plus(today,-1)),ev('late','Недоделано',plus(today,-1))];

let page=await open({events:seed,marks:[{event_id:'late',day:plus(today,-1),done:false,task:true,position:5}]});await toWeek(page);
// Seven days fully visible, today inside, unfinished week task moved, ordinary event left alone.
const week=m=>page.locator(`[data-week="${m}"]`),strip=await page.locator('#week-strip').boundingBox();
{const w=await week(monday).boundingBox();assert.ok(Math.abs(w.width*3+44-strip.width)<2,'three weeks side by side');assert.ok(Math.abs(w.x+w.width/2-(strip.x+44+(strip.width-44)/2))<3,'this week in the middle');
 let y=0;for(let i=0;i<7;i++){const b=await col(page,plus(monday,i)).boundingBox();assert.ok(Math.abs(b.x-w.x)<2&&b.y>y&&b.y+b.height<=strip.y+strip.height+1,'row '+i);y=b.y;}const size=q=>page.locator(q).first().evaluate(e=>parseFloat(getComputedStyle(e).fontSize)),cell=`[data-week-date="${monday}"] .day-mark `;assert.equal(await page.locator('#week-strip .date-rail>div').count(),7);assert.ok(await size('#week-strip .date-rail b')>await size(cell+'b'),'the rail leads, cells repeat the weekday quietly');assert.ok(await size(cell+'b')>await size(cell+'small'),'the weekday is bigger than the date');assert.match(await col(page,monday).locator('.day-mark b').textContent(),/пн/);}
assert.ok((await titles(page,today)).some(x=>x.includes('Недоделано')));let s=await stored(page);assert.equal(s.events.find(e=>e.id==='late').date,today);assert.equal(s.events.find(e=>e.id==='old').date,plus(today,-1));
// Type + Enter, twice in a row without clicking again.
const input=col(page,other).locator('.week-add input');{const b=await input.boundingBox();await page.mouse.move(b.x+8,b.y+13);await page.mouse.down();await page.waitForTimeout(120);await page.mouse.up();}await page.waitForTimeout(80);assert.equal(await page.locator('dialog[open]').count(),0,'a slow press on + does not open the sheet');await page.keyboard.type('Купить кофе');await page.keyboard.press('Enter');await page.keyboard.type('Позвонить маме');await page.keyboard.press('Enter');
assert.deepEqual((await titles(page,other)).filter(x=>/Купить|Позвонить/.test(x)),['Купить кофе','Позвонить маме']);
// Tick; the repeating event is ticked for one day only.
await col(page,other).locator('.todo',{hasText:'Купить кофе'}).locator('.todo-check').click();await col(page,today).locator('.todo',{hasText:'Зарядка'}).locator('.todo-check').click();
assert.equal(await page.locator('.todo.done',{hasText:'Зарядка'}).count(),1);assert.equal(await col(page,other).locator('.todo.done',{hasText:'Купить кофе'}).count(),1);
// Reorder, move to another day, repeating events refuse, Someday and back.
await drag(page,col(page,other).locator('.todo',{hasText:'Позвонить'}),col(page,other).locator('.day-mark'));assert.match((await titles(page,other))[0],/Позвонить/);
await drag(page,col(page,other).locator('.todo',{hasText:'Позвонить'}),col(page,plus(monday,4)).locator('.day-mark'));s=await stored(page);assert.equal(s.events.find(e=>e.title==='Позвонить маме').date,plus(monday,4));assert.equal(await page.locator('dialog[open]').count(),0,'a drag is not a click');
await drag(page,col(page,today).locator('.todo',{hasText:'Зарядка'}),col(page,other).locator('.day-mark'));assert.match(await page.locator('#notice').innerText(),/переносится целиком/);assert.equal(await page.locator('.todo-ghost').count(),0);
await page.locator('#someday-toggle').click();await page.locator('#someday-form input').fill('Выучить испанский');await page.keyboard.press('Enter');
await drag(page,col(page,plus(monday,4)).locator('.todo',{hasText:'Позвонить'}),page.locator('#someday-toggle'));s=await stored(page);assert.ok(!s.events.some(e=>e.title==='Позвонить маме'));assert.equal(s.week.someday.length,2);
await drag(page,page.locator('#someday-list .todo',{hasText:'Выучить'}),col(page,plus(monday,5)).locator('.day-mark'));s=await stored(page);assert.equal(s.events.find(e=>e.title==='Выучить испанский').date,plus(monday,5));assert.equal(s.week.someday.length,1);
await page.locator('#someday-list [data-edit]').click();await page.locator('.todo-edit').fill('Позвонить бабушке');await page.keyboard.press('Enter');assert.equal((await stored(page)).week.someday[0].title,'Позвонить бабушке');
if(shots)await page.screenshot({path:shots+'/week-calm.png'});
// The usual event sheet opens from the title; its changes show up here.
await col(page,today).locator('[data-open]',{hasText:'Встреча'}).click();await page.locator('#event-dialog[open]').waitFor();await page.locator('[name=title]').fill('Созвон');await page.locator('#event-form [type=submit]').click();await col(page,today).locator('.todo',{hasText:'Созвон'}).waitFor();
// An empty place in a cell opens the same sheet as in the month table.
await col(page,plus(monday,3)).click({position:{x:12,y:60}});await page.locator('#event-dialog[open]').waitFor();assert.equal(await page.locator('[name=date]').inputValue(),plus(monday,3));await page.locator('#event-dialog [data-close]').first().click();
// Scrolling goes on past the rendered weeks; back with Today.
const first=()=>page.evaluate(()=>{const s=document.querySelector('#week-strip'),m=s.scrollLeft+44+(s.clientWidth-44)/2;return [...s.querySelectorAll('[data-week]')].find(c=>c.offsetLeft<=m&&c.offsetLeft+c.offsetWidth>=m).dataset.week;});
await page.locator('#week-strip').evaluate(s=>{s.scrollLeft=s.scrollWidth;});await page.waitForTimeout(400);const far=await first();assert.ok(far>=plus(monday,7*18));assert.ok(await week(plus(far,70)).count(),'more weeks are added');
await page.locator('#today').click();await page.waitForTimeout(300);assert.equal(await first(),monday);
// Minimal: nothing moves, both sides are covered up to the edges of the week.
const before=await col(page,monday).boundingBox();await page.locator('#minimal').click();
if(shots)for(const ms of [180,170,170]){await page.waitForTimeout(ms);await page.screenshot({path:`${shots}/week-curtain-${ms}-${Date.now()%1e5}.png`});}
await page.waitForTimeout(1200);{const now=await col(page,monday).boundingBox();for(const k of ['x','y','width','height'])assert.ok(Math.abs(now[k]-before[k])<2,'the week stays put: '+k+' '+before[k]+' → '+now[k]);}
let c=await page.locator('#week-view .curtain-left').boundingBox();assert.ok(Math.abs(c.x+c.width-before.x)<2,'left curtain meets the week');c=await page.locator('#week-view .curtain-right').boundingBox();assert.ok(Math.abs(c.x-before.x-before.width)<2,'right curtain meets the week');assert.equal(await page.locator('.curtain').first().innerText(),'','no buttons on the sides');
if(shots)await page.screenshot({path:shots+'/week-minimal.png'});
await page.locator('#week-view .curtain-right').click();await page.waitForTimeout(1200);assert.equal(await first(),plus(monday,7));await page.locator('#week-view .curtain-left').click();await page.waitForTimeout(1200);assert.equal(await first(),monday);
// Month in minimal mode: same column, no date rail, one date label per row.
await page.locator('.toolbar [data-level=month]').click();await page.waitForTimeout(700);assert.ok(await page.locator('#week-view').isHidden());await page.locator('#today').click();await page.locator('#minimal').click();await page.waitForTimeout(1200);
const month=page.locator('.month.selected'),mb=await month.boundingBox(),look=()=>month.evaluate(m=>[m,m.querySelector('.day'),m.querySelector('.tag'),m.querySelector('h2')].map(e=>{const c=getComputedStyle(e);return [c.background,c.border,c.fontSize,c.padding,c.color];})),plain=await look();await page.locator('#minimal').click();
if(shots)for(const n of [1,2,3]){await page.waitForTimeout(170);await page.screenshot({path:`${shots}/month-curtain-${n}.png`});}
await page.waitForTimeout(1200);const mm=await month.boundingBox();assert.ok(Math.abs(mm.x-mb.x)<2&&Math.abs(mm.width-mb.width)<2,'month stays put');assert.deepEqual(await look(),plain,'month looks the same');
c=await page.locator('#board-stage .curtain-left').boundingBox();assert.ok(Math.abs(c.x+c.width-mm.x)<2);assert.ok(await month.locator('.day-mark').first().isVisible());
assert.equal(await page.evaluate(()=>{const r=document.querySelector('.date-rail').getBoundingClientRect();return !!document.elementFromPoint(r.x+20,r.y+200).closest('.curtain');}),true,'the date rail is covered');
if(shots)await page.screenshot({path:shots+'/month-minimal.png'});
const sel=await page.locator('.month.selected').getAttribute('data-month-column');await page.locator('#board-stage .curtain-right').click();await page.waitForTimeout(1200);assert.equal(await page.locator('.month.selected').getAttribute('data-month-column'),String(Number(sel)+1));
{const b=await page.locator('.month.selected').boundingBox();assert.ok(Math.abs(b.x-mb.x)<3,'next month lands in the same place');}
// The week view is remembered after a reload.
await toWeek(page);await page.reload();await page.waitForFunction(()=>document.body.dataset.zoom==='week');await col(page,today).waitFor();await page.waitForTimeout(500);
// Year from the week and back.
await page.locator('.toolbar [data-level=year]').click();await page.waitForTimeout(800);assert.equal(await page.locator('body').getAttribute('data-zoom'),'year');await toWeek(page);
// Free plan: the fourth task of a day brings the offer and keeps the typed text.
page=await open({plan:'free'});await toWeek(page);const box=col(page,today).locator('.week-add input');await box.click();for(let i=1;i<=4;i++){await page.keyboard.type('Дело '+i);await page.keyboard.press('Enter');}
await page.locator('#upsell-dialog[open]').waitFor();assert.equal((await stored(page)).events.length,3);assert.equal(await box.inputValue(),'Дело 4');
// Dark theme in English has no Russian left.
page=await open({theme:'dark',lang:'en',events:seed.map(e=>({...e,title:'Task '+e.id}))});await toWeek(page);const txt=await page.locator('#week-view').innerText();assert.ok(!/[а-яё]/i.test(txt),txt.slice(0,300));if(shots)await page.screenshot({path:shots+'/week-dark.png'});
// Phone: a whole week on the screen, long press drags, a swipe turns the week, no sideways page scroll.
page=await open({size:{width:390,height:844},hasTouch:true,isMobile:true,events:seed});await toWeek(page);
const at=async m=>{const b=await page.locator(`[data-week="${m}"]`).boundingBox();return Math.abs(b.x-44)<3&&Math.abs(b.width-346)<3;};assert.ok(await at(monday));assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
if(shots)await page.screenshot({path:shots+'/week-mobile.png'});
const cdp=await page.context().newCDPSession(page),touch=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y])=>({x,y}))});
const t=await col(page,today).locator('.todo',{hasText:'Встреча'}).boundingBox(),x=t.x+60,y=t.y+12,target=await page.locator('#someday').boundingBox();
await touch('touchStart',[[x,y]]);await page.waitForTimeout(450);for(let i=1;i<=8;i++)await touch('touchMove',[[x,y+(target.y+14-y)*i/8]]);
if(shots)await page.screenshot({path:shots+'/week-mobile-drag.png'});
await touch('touchEnd',[]);await page.waitForTimeout(150);assert.equal((await stored(page)).week.someday[0]?.title,'Встреча с командой');
await page.locator('#week-strip').evaluate(s=>{s.scrollBy({left:300,behavior:'smooth'});});await page.waitForTimeout(1000);assert.ok(await at(plus(monday,7)),'a swipe lands on the next week');
assert.deepEqual(errors,[]);console.log('PASS: week table, add/tick/reorder/move/Someday/rollover, sheet, paging, curtains in week and month, free limit, dark+en, phone');await browser.close();

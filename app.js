import {key,parse,windowMonths,occurs,validate} from './dates.js';
import {eventColors} from './colors.js';
import * as store from './store.js';
import {config} from './config.js';
import {t,lang,locale,monthNames,weekdaysShort,applyStatic} from './i18n.js';
import {mountPrefs} from './prefs.js';
import {mountTimePicker} from './time-wheel.js';
import {mountDatePicker} from './date-pick.js';
import {mountZoom} from './zoom.js';
import {mountWeek} from './week.js';
import {importLocalWeek,readLocal as localWeek} from './week-store.js';
import {readCalendarFile,parseICS,toCalemday,withoutDuplicates} from './ics.js';
import {plan,planUntil,setPlan,features,PRICES,TERMS,BUNDLE_SAVING} from './plan.js';
import {supertableItems} from './supertable-sync.js';
import {registerApp,mountInstall,offerLater} from './install.js';
const $=s=>document.querySelector(s), today=()=>new Date();
let year=today().getFullYear(),month=today().getMonth(),events=[],user=null,selectedDate=key(today()),busy=false;
let centerMonth={y:year,m:month},zoom,week,datePicker;
let minimal=false;try{minimal=localStorage.getItem('calemday.minimal')==='true';}catch{}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function tag(e,tint){if(e.source==='supertable')return `<a class="tag tag-st${e.done?' done':''}" href="https://supertable.day/" target="_blank" rel="noopener" style="--tint:${tint.bg};--tint-ink:${tint.ink}" title="${t(e.kind==='order'?'Заказ из SuperTable':'Платёж из SuperTable')}"><i aria-hidden="true">${e.kind==='order'?'◆':'₸'}</i>${esc(e.title)}${e.amount?` <time>${e.amount.toLocaleString(locale)}</time>`:''}</a>`;return `<button class="tag" style="--tint:${tint.bg};--tint-ink:${tint.ink}" data-event="${esc(e.id)}">${e.start_time?`<time>${esc(e.start_time.slice(0,5))}</time>`:''}${esc(e.title)}</button>`;}
function dayTags(date){const rows=onDate(date),colors=eventColors(rows,date);return rows.map(e=>tag(e,colors.get(e.id))).join('');}
// SuperTable orders and payments (bundle only), computed per month on demand.
let stDebts=[],stCache=new Map();
function stOn(date){if(!stDebts.length)return [];const m=date.slice(0,7);if(!stCache.has(m))stCache.set(m,supertableItems(stDebts,m));return stCache.get(m).filter(i=>i.date===date);}
function ownOn(date){return events.filter(e=>occurs(e,date));}
function onDate(date){return [...ownOn(date),...stOn(date)].sort((a,b)=>(a.start_time||'').localeCompare(b.start_time||''));}
function notice(message){$('#notice').textContent=t(String(message));clearTimeout(notice.timer);notice.timer=setTimeout(()=>$('#notice').textContent='',6000);}
function render(){
  const panel=document.querySelector('#search-results');if(panel){panel.hidden=true;document.querySelector('#global-search').setAttribute('aria-expanded','false');}
  $('#year').value=zoom?.level==='week'?week.year:year;paintMinimal();
  const previousScroll=$('#board').scrollLeft;
  $('#board').innerHTML='<section class="date-rail" aria-label="'+t('Число')+'"><h2>'+t('Дата')+'</h2>'+Array.from({length:31},(_,i)=>`<div data-rail-day="${i+1}"><b>${i+1}</b><small></small></div>`).join('')+'</section>'+Array.from({length:64},(_,i)=>i-26).map(m=>{
    const monthDate=new Date(year,m,1,12),columnYear=monthDate.getFullYear(),columnMonth=monthDate.getMonth(),name=monthNames[columnMonth];
    let rows='';
    for(let day=1;day<=31;day++){
      if(day>new Date(columnYear,columnMonth+1,0).getDate()){rows+='<div class="day unavailable" aria-hidden="true"></div>';continue;}
      const date=new Date(columnYear,columnMonth,day,12),s=key(date);
      const wd=date.getDay();rows+=`<div class="day ${s===key(today())?'today':''}" data-date="${s}" tabindex="0" role="group" aria-label="${day} ${name} ${columnYear}, ${t('добавить событие')}"><span class="day-mark${wd===0||wd===6?' weekend':''}" aria-hidden="true">${day}<small>${weekdaysShort[wd]}</small></span><div class="tags">${dayTags(s)}</div><button type="button" class="day-add" tabindex="-1" aria-label="${t('Добавить событие')}" title="${t('Добавить событие')}">+</button></div>`;
    }
    return `<section class="month ${m===month?'selected':''}" data-month-column="${m}" aria-label="${name} ${columnYear}"><h2>${name}${columnYear!==year?' · '+columnYear:''}</h2>${rows}</section>`;
  }).join('');
  $('#board').scrollLeft=previousScroll;requestAnimationFrame(()=>{updateWeekdays();markFullDays();});
  const tasks=onDate(key(today())).map(e=>(e.start_time?e.start_time.slice(0,5)+' ':'')+e.title).join(' · ')||t('День открыт для новых планов');
  if($('#today-tasks').textContent!==tasks){$('#today-tasks').textContent=tasks;$('#today-tasks').classList.remove('typing');void $('#today-tasks').offsetWidth;$('#today-tasks').classList.add('typing');}
  const nearest=Math.max(-24,Math.min(35,(today().getFullYear()-year)*12+today().getMonth()));
  const menuMonths=Array.from({length:60},(_,i)=>i-24).sort((a,b)=>Math.abs(a-nearest)-Math.abs(b-nearest)||b-a);
  $('#month-menu').innerHTML='<div class="month-options">'+menuMonths.map(i=>{const d=new Date(year,i,1);return `<button class="month-option" data-month="${i}" ${i===nearest?'aria-current="date"':''}><span>${monthNames[d.getMonth()]}</span><small>${d.getFullYear()}</small></button>`;}).join('')+'</div>';
  $('#storage-state').textContent=user?(store.cloudEnabled?t('Облачный календарь'):t('Облако не подключено')):t('На этом устройстве');
  const lo=$('#login-open');lo.classList.toggle('signed-in',!!user);lo.setAttribute('aria-label',user?t('Аккаунт'):t('Войти'));lo.innerHTML=user?`<svg class="profile-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="8.5" r="3.8"/><path d="M4.8 20c1.2-3.6 4-5.4 7.2-5.4s6 1.8 7.2 5.4"/></svg><span class="label">${t('Аккаунт')}</span>`:t('Войти');
}
async function reload(){events=await store.load(user);render();zoom?.refresh();}
function paintMinimal(){$('#minimal').setAttribute('aria-checked',String(minimal));$('#minimal').title=minimal?t('Раскрыть таблицу'):t('Включить минимализм');$('#minimal').innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="5" width="18" height="14" rx="2"/>'+(minimal?'':'<path d="M3 10h18M10 10v9"/>')+'</svg>';document.body.classList.toggle('minimal',minimal);}
function move(m){zoom?.reset();month=Math.max(-24,Math.min(35,m));render();scrollToMonth();}
function scrollToMonth(){if(zoom?.level==='week')week.place();const column=$('[data-month-column="'+month+'"]');if(column){const board=$('#board');board.scrollLeft=column.offsetLeft-44-(board.clientWidth-44-column.getBoundingClientRect().width)/2;updateWeekdays();}}
window.addEventListener('resize',scrollToMonth);
// The "+" button appears only in cells whose chips leave no free space to click.
function markFullDays(){const rows=[...document.querySelectorAll('#board .day[data-date]')].filter(d=>d.querySelector('.tags').firstElementChild);const full=rows.map(day=>{const tags=day.querySelector('.tags'),box=tags.getBoundingClientRect(),last=tags.lastElementChild.getBoundingClientRect();return tags.scrollHeight>tags.clientHeight+1||last.bottom>box.bottom+1||box.right-last.right<48;});document.querySelectorAll('#board .day.full').forEach(d=>d.classList.remove('full'));rows.forEach((d,i)=>{if(full[i])d.classList.add('full');});}
let fullTimer;window.addEventListener('resize',()=>{clearTimeout(fullTimer);fullTimer=setTimeout(markFullDays,150);});
function goToMonth(y,m,day){const same=y===year;year=y;month=m;if(![...$('#year').options].some(o=>Number(o.value)===year))$('#year').add(new Option(year,year));if(same){$('#year').value=year;document.querySelectorAll('.month.selected').forEach(c=>c.classList.remove('selected'));$(`[data-month-column="${m}"]`)?.classList.add('selected');}else render();scrollToMonth();if(day){const row=$(`[data-month-column="${m}"] [data-date="${day}"]`);if(row){row.classList.remove('flash');void row.offsetWidth;row.classList.add('flash');}}}
function markedDays(y){const out=new Set();if(!events.length&&!stDebts.length)return out;for(let d=new Date(y,0,1,12);d.getFullYear()===y;d.setDate(d.getDate()+1)){const k=key(d);if(events.some(e=>occurs(e,k))||stOn(k).length)out.add(k);}return out;}
function resetForm(date=selectedDate){const f=$('#event-form');f.reset();f.elements.id.value='';f.elements.start_time.value='';f.elements.end_time.value='';f.elements.until.value='';datePicker?.close();f.elements.date.value=date;$('#event-heading').textContent=t('Новое событие');$('#delete-event').hidden=true;$('#event-error').textContent='';$('#all-day').checked=true;allDayChanged();repeatChanged();}
let timePicker;
function allDayChanged(){const on=$('#all-day').checked,f=$('#event-form');$('#time-row').classList.toggle('off',on);for(const k of ['start_time','end_time'])f.elements[k].disabled=on;f.querySelectorAll('[data-time-for]').forEach(b=>b.disabled=on);timePicker??=mountTimePicker(f);if(on)timePicker.close();else timePicker.paint();}
function quickDates(){datePicker??=mountDatePicker($('#event-form'));datePicker.paint();const base=today();$('#event-form').querySelectorAll('[data-quick-date]').forEach(b=>{const d=new Date(base);d.setDate(d.getDate()+Number(b.dataset.quickDate));b.classList.toggle('active',$('#event-form').elements.date.value===key(d));});}
function repeatChanged(){const repeat=$('#event-form').elements.repeat.value!=='none';$('#until-field').hidden=!repeat;$('#repeat-hint').hidden=!repeat;}
function openDay(date,id){selectedDate=date;$('#day-weekday').textContent=parse(date).toLocaleDateString(locale,{weekday:'long'});$('#day-heading').textContent=parse(date).toLocaleDateString(locale,{day:'numeric',month:'long',year:'numeric'});$('#day-events').innerHTML=dayTags(date);resetForm(date);if(id)edit(id);$('#day-events-wrap').hidden=!dayTags(date);quickDates();if(!$('#event-dialog').open)$('#event-dialog').showModal();if(!id)setTimeout(()=>$('#event-form').elements.title.focus(),30);}
function edit(id){const e=events.find(e=>e.id===id);if(!e)return;resetForm();for(const field of ['id','title','date','start_time','end_time','repeat','until','notes'])$('#event-form').elements[field].value=(/_time$/.test(field)?e[field]?.slice(0,5):e[field])??'';$('#event-heading').textContent=e.repeat==='none'?t('Редактировать событие'):t('Редактировать всю серию');$('#delete-event').hidden=false;$('#all-day').checked=!e.start_time;allDayChanged();repeatChanged();quickDates();}
async function mutation(action){if(busy)return;busy=true;$('#event-error').textContent='';$('#event-form').querySelectorAll('button').forEach(b=>b.disabled=true);try{await action();await reload();$('#event-dialog').close();notice(t('Сохранено'));}catch(e){if(e.message==='DAY_LIMIT'){upsell('calemday','day');}else $('#event-error').textContent=t(e.message);}finally{busy=false;$('#event-form').querySelectorAll('button').forEach(b=>b.disabled=false);allDayChanged();}}
$('#event-form').onsubmit=e=>{e.preventDefault();const f=e.currentTarget;mutation(async()=>{const data=Object.fromEntries(new FormData(f));data.id=data.id||crypto.randomUUID();data.color=events.find(e=>e.id===data.id)?.color||['amber','rose','blue','lilac'][crypto.getRandomValues(new Uint32Array(1))[0]%4];for(const k of ['start_time','end_time','until'])data[k]=data[k]||null;if($('#all-day').checked){data.start_time=null;data.end_time=null;}if(data.repeat==='none')data.until=null;validate(data);const was=events.find(x=>x.id===data.id);if((!was||was.date!==data.date)&&ownOn(data.date).filter(x=>x.id!==data.id).length>=features().perDay)throw Error('DAY_LIMIT');await store.save(data,events,user);});};
$('#delete-event').onclick=()=>{const f=$('#event-form');if(confirm(f.elements.repeat.value==='none'?t('Удалить событие?'):t('Удалить всю серию повторяющихся событий?')))mutation(()=>store.remove(f.elements.id.value,events,user));};
$('#new-event').onclick=()=>resetForm();$('#event-form').addEventListener('change',e=>{if(e.target.name==='repeat')repeatChanged();if(e.target.id==='all-day'){allDayChanged();if(!$('#all-day').checked)timePicker.suggest();}if(e.target.name==='date'||e.target.name==='until')quickDates();});$('#event-form').addEventListener('click',e=>{const b=e.target.closest('[data-quick-date]');if(!b)return;const d=new Date(today());d.setDate(d.getDate()+Number(b.dataset.quickDate));$('#event-form').elements.date.value=key(d);quickDates();});
$('#today').onclick=()=>{if(zoom?.level==='week'){week.goTo(key(today()));return;}if(zoom?.toMonth(today().getFullYear(),today().getMonth()))return;year=today().getFullYear();month=today().getMonth();render();scrollToMonth();};
$('#board').onclick=e=>{if(e.target.closest('.tag-st'))return;const row=e.target.closest('[data-date]');if(row)openDay(row.dataset.date,e.target.closest('[data-event]')?.dataset.event);};
$('#day-events').onclick=e=>{const tag=e.target.closest('[data-event]');if(tag)edit(tag.dataset.event);};
for(let y=year-50;y<=year+50;y++)$('#year').add(new Option(y,y));
$('#year').onchange=e=>{if(zoom?.level==='week'){week.goTo(e.target.value+week.day.slice(4));return;}if(zoom&&zoom.level!=='month'){zoom.setYear(Number(e.target.value));return;}year=Number(e.target.value);render();scrollToMonth();};
// Minimal mode (desktop): colour spreads from the edges of the current month or week and covers its neighbours.
// The column itself does not move or resize; the curtains are in week.css.
$('#minimal').onclick=()=>{minimal=!minimal;try{localStorage.setItem('calemday.minimal',minimal);}catch{}if(zoom?.level!=='week'){month=centerOffset();if(minimal)glideTo(month);}paintMinimal();};
function centerOffset(){return (centerMonth.y-year)*12+centerMonth.m;}
function glideTo(m){const column=$('[data-month-column="'+m+'"]'),board=$('#board');if(!column)return;document.querySelectorAll('.month.selected').forEach(c=>c.classList.remove('selected'));column.classList.add('selected');month=m;board.scrollTo({left:column.offsetLeft-44-(board.clientWidth-44-column.offsetWidth)/2,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});}
function stepMonth(direction){glideTo(Math.max(-24,Math.min(35,(performance.now()-stepMonth.at<600?month:centerOffset())+direction)));stepMonth.at=performance.now();}
stepMonth.at=-1e4;
document.querySelectorAll('[data-month-step]').forEach(c=>c.onclick=()=>stepMonth(Number(c.dataset.monthStep)));
// A sideways swipe over a curtain turns the page too (the curtain lies above the scrolling board).
{let sum=0,rest;document.querySelectorAll('.curtain').forEach(c=>c.addEventListener('wheel',e=>{if(e.ctrlKey||Math.abs(e.deltaX)<=Math.abs(e.deltaY))return;e.preventDefault();clearTimeout(rest);rest=setTimeout(()=>{sum=0;},180);if(sum===null)return;sum+=e.deltaX;if(Math.abs(sum)>60){const direction=Math.sign(sum);sum=null;if(c.dataset.monthStep)stepMonth(direction);else week.step(direction);}},{passive:false}));}
let closeTimer;
function positionMenu(){const box=$('#month-menu-toggle').getBoundingClientRect();const el=$('#month-menu');el.style.left=Math.max(6,Math.min(box.left,innerWidth-el.offsetWidth-6))+'px';el.style.top=(box.top-5)+'px';}
function menu(open){if(!$('#account-view').hidden)open=false;clearTimeout(closeTimer);$('#month-menu').hidden=!open;$('#month-menu-toggle').setAttribute('aria-expanded',String(open));if(open){positionMenu();$('#month-menu .month-options').scrollLeft=0;$('#month-menu .month-options').scrollTop=0;}}
function queueClose(e){if(e.pointerType==='mouse')closeTimer=setTimeout(()=>{if(!$('#month-menu').contains(document.activeElement))menu(false);},180);}
$('#month-menu-toggle').addEventListener('pointerenter',e=>{clearTimeout(closeTimer);if(e.pointerType==='mouse'&&innerWidth>740)menu(true);});
$('#month-menu-toggle').addEventListener('pointerleave',queueClose);
$('#month-menu').addEventListener('pointerenter',()=>clearTimeout(closeTimer));
$('#month-menu').addEventListener('pointerleave',queueClose);
$('#month-menu-toggle').onclick=()=>{if(!$('#account-view').hidden){$('#account-view').hidden=true;$('#calendar-view').hidden=false;document.body.classList.remove('account-open');menu(false);scrollToMonth();return;}menu(matchMedia('(hover:hover)').matches || $('#month-menu').hidden);};
$('#month-menu').onclick=e=>{const b=e.target.closest('[data-month]');if(b){move(Number(b.dataset.month));menu(false);$('#month-menu-toggle').focus();}};
document.addEventListener('keydown',e=>{if(e.key==='Escape')menu(false);});
document.addEventListener('click',e=>{if(!e.target.closest('.month-nav'))menu(false);});
window.addEventListener('resize',()=>{if(!$('#month-menu').hidden)positionMenu();});
$('#board').addEventListener('keydown',e=>{if(e.target.matches('[data-date]')&&(e.key==='Enter'||e.key===' ')){e.preventDefault();openDay(e.target.dataset.date);}});
function account(){ if(zoom?.level!=='week')zoom?.reset();menu(false);document.body.classList.add('account-open');$('#calendar-view').hidden=true;$('#account-view').hidden=false;$('#account-email').textContent=user?user.email:t('Локальный режим · данные хранятся в этом браузере');$('#logout').hidden=!user;$('#timezone').textContent=Intl.DateTimeFormat().resolvedOptions().timeZone;let name='';try{name=localStorage.getItem('calemday.name')||'';}catch{}$('#display-name').value=name;const shown=name||(user?user.email.split('@')[0]:t('Гость'));$('#profile-name').textContent=shown;$('#profile-avatar').textContent=shown.split(/[\s._-]+/).filter(Boolean).slice(0,2).map(w=>w[0]).join('').toUpperCase()||'C';$('#profile-storage').textContent=user?t('Облако'):t('Этот браузер');$('#profile-storage').classList.toggle('cloud',!!user);$('#profile-login').hidden=!!user;const now=today(),m=key(now).slice(0,7);$('#stat-total').textContent=events.length;$('#stat-repeat').textContent=events.filter(e=>e.repeat!=='none').length;$('#stat-month').textContent=events.filter(e=>e.date.startsWith(m)).length; accountExtras(); }
async function accountExtras(){paintPlans();const chip=$('#account-plan'),move=$('#import-local');chip.hidden=true;move.hidden=true;if(!user||!store.cloudEnabled)return;
 let local=[];try{local=[...store.localEvents(),...localWeek(null).someday];}catch{}if(local.length){move.textContent=t('Перенести в аккаунт события с этого устройства')+` (${local.length})`;move.hidden=false;}
 chip.textContent=t(TIER_INFO[plan()].name);chip.classList.toggle('bundle',plan()!=='free');chip.hidden=false;}
$('#import-local').onclick=async e=>{const b=e.currentTarget;b.disabled=true;try{const n=await store.importLocal(user)+await importLocalWeek(user);await reload();notice(t('Перенесено событий:')+' '+n);b.hidden=true;}catch(error){notice(error.message);}finally{b.disabled=false;}};
// Google Calendar import from an .ics file or the .zip Google exports.
let pendingImport=[];
$('#ics-file').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;try{const texts=await readCalendarFile(file);const parsed=toCalemday(texts.flatMap(parseICS));if(!parsed.events.length){notice(t('В файле не найдено событий.'));return;}const fresh=withoutDuplicates(parsed.events,events);pendingImport=fresh;showImport(parsed,fresh);}catch(error){notice(error?.message||t('Не удалось прочитать файл.'));}};
function showImport(parsed,fresh){$('#import-new').textContent=fresh.length;$('#import-dupes').textContent=parsed.events.length-fresh.length;$('#import-skipped').textContent=parsed.skipped;const list=[...fresh].sort((a,b)=>a.date.localeCompare(b.date)||(a.start_time||'').localeCompare(b.start_time||''));$('#import-list').innerHTML=list.slice(0,8).map(e=>`<li><span>${esc(parse(e.date).toLocaleDateString(locale,{day:'numeric',month:'short',year:'numeric'}))}${e.start_time?' · '+esc(e.start_time):''}</span><b>${esc(e.title)}</b>${e.repeat!=='none'?`<em>${t('повтор')}</em>`:''}</li>`).join('')+(list.length>8?`<li class="more">${t('и ещё')} ${list.length-8}</li>`:'');$('#import-note').textContent=[user?t('События сохранятся в вашем облачном календаре.'):t('События сохранятся в этом браузере.'),parsed.simplified?t('Повторы со сложным правилом добавлены одним днём:')+' '+parsed.simplified+'.':''].filter(Boolean).join(' ');$('#import-error').textContent='';$('#import-confirm').disabled=!fresh.length;$('#import-confirm').textContent=fresh.length?t('Импортировать')+' '+fresh.length:t('Нечего импортировать');$('#import-dialog').showModal();}
document.querySelectorAll('[data-close-import]').forEach(b=>b.onclick=()=>$('#import-dialog').close());
$('#import-confirm').onclick=async()=>{const b=$('#import-confirm');b.disabled=true;$('#import-error').textContent='';try{const colors=['amber','rose','blue','lilac'];let rows=pendingImport.map((e,i)=>({...e,id:crypto.randomUUID(),color:colors[i%4]})).filter(e=>{try{validate(e);return true;}catch{return false;}});let capped=0;if(features().perDay<Infinity){const per=new Map();rows=rows.filter(e=>{const n=per.get(e.date)??ownOn(e.date).length;if(n>=features().perDay){capped++;return false;}per.set(e.date,n+1);return true;});}const n=await store.saveMany(rows,events,user);await reload();$('#import-dialog').close();notice(t('Импортировано событий:')+' '+n+(capped?'. '+t('Не вошло из-за лимита 3 дел в день:')+' '+capped:''));account();}catch(error){$('#import-error').textContent=t(error.message);b.disabled=false;}};
// Plans: free, Calemday (half a year) and Calemday + SuperTable (a year), paid with Finik.
const termLabel=id=>TERMS[id]===12?t('за год'):t('за полгода');
const saving=id=>id==='bundle'?`<span class="tier-saving">${t('Выгода')} ${BUNDLE_SAVING.toLocaleString(locale)} ${t('сом')}</span>`:'';
const TIER_INFO={free:{name:'Бесплатно',perks:['До 3 дел в один день','2 темы','Месячный вид, повторы, облако']},
 calemday:{name:'Calemday',perks:['Без ограничения дел в день','4 темы','Годовой обзор']},
 bundle:{name:'Calemday + SuperTable',perks:['Всё из Calemday и обзор на 6 лет','8 тем, включая новые трендовые','Заказы и регулярные платежи из SuperTable в календаре','Доступ к SuperTable: доходы, расходы, долги']}};
const fmtDate=d=>(s=>s.endsWith('.')?s.slice(0,-1):s)(d.toLocaleDateString(locale,{day:'numeric',month:'long',year:'numeric'}));
async function refreshPlan(){if(!user)return;try{const p=await store.myPlan();setPlan(p.plan,p.until);}catch{}
 const want=plan()==='bundle';if(!want&&stDebts.length){stDebts=[];stCache.clear();render();zoom?.refresh();}
 if(want){try{stDebts=await store.supertableDebts();stCache.clear();render();zoom?.refresh();}catch{}}}
function paintPlans(){const box=$('#plan-options'),status=$('#plan-status'),cur=plan(),until=planUntil();$('#plan-error').textContent='';
 status.textContent=!user?t('Войдите, чтобы оплатить тариф.'):cur==='free'?t('Сейчас у вас бесплатный тариф.'):t('Ваш тариф:')+' '+t(TIER_INFO[cur].name)+(until?', '+t('активен до')+' '+fmtDate(until)+'.':', '+t('без срока')+'.');
 box.innerHTML=['free','calemday','bundle'].map(id=>{const info=TIER_INFO[id],mine=id===cur,price=PRICES[id];
  const action=id==='free'?(mine?`<span class="tier-current">${t('Ваш тариф')}</span>`:''):!user?`<button type="button" class="primary" data-login-pay>${t('Войти и оплатить')}</button>`:(cur==='bundle'&&id==='calemday')||(cur!=='free'&&!until)?'':`<button type="button" class="${mine||id==='bundle'?'primary':'secondary'}" data-pay-plan="${id}">${mine?(TERMS[id]===12?t('Продлить на год'):t('Продлить на полгода')):t('Оплатить')} · ${price.toLocaleString(locale)} ${t('сом')}</button>`;
  return `<article class="tier${mine?' mine':''}${id==='bundle'?' featured':''}"><header><h3>${t(info.name)}</h3>${mine&&id!=='free'?`<em>${t('Ваш тариф')}</em>`:''}</header><p class="tier-price">${price?`<b>${price.toLocaleString(locale)}</b> ${t('сом')} <small>${termLabel(id)}</small>${saving(id)}`:`<b>0</b> ${t('сом')}`}</p><ul>${info.perks.map(x=>`<li>${t(x)}</li>`).join('')}</ul>${action}</article>`;}).join('');}
async function pay(id,button){$('#plan-error').textContent='';document.querySelectorAll('[data-pay-plan]').forEach(x=>x.disabled=true);button?.classList.add('loading');try{location.assign(await store.checkout(id,lang));}catch(error){$('#plan-error').textContent=t(error.message);$('#upsell-error')&&($('#upsell-error').textContent=t(error.message));document.querySelectorAll('[data-pay-plan]').forEach(x=>x.disabled=false);button?.classList.remove('loading');}}
// Offer card: in a dialog (themes, the daily limit) or over a blurred overview (year and 6-year views).
const UPSELL_REASON={day:'На бесплатном тарифе можно добавить до 3 дел в один день.',theme:'Эта тема входит в платный тариф.',year:'Годовой обзор открывается на тарифе Calemday.',years:'Обзор на 6 лет открывается на тарифе Calemday + SuperTable.'};
function upsellCard(tier,reason,inline){const info=TIER_INFO[tier];return `<span class="eyebrow">${t('ТАРИФ')}</span><h2 id="upsell-title">${t(info.name)}</h2><p class="upsell-reason">${t(UPSELL_REASON[reason])}</p><ul>${info.perks.map(x=>`<li>${t(x)}</li>`).join('')}</ul><p class="tier-price"><b>${PRICES[tier].toLocaleString(locale)}</b> ${t('сом')} <small>${termLabel(tier)}</small>${saving(tier)}</p><div class="upsell-actions">${user?`<button type="button" class="primary" data-pay-plan="${tier}">${t('Оплатить через Finik')}</button>`:`<button type="button" class="primary" data-login-pay>${t('Войти и оплатить')}</button>`}<button type="button" class="text-btn" data-upsell-close>${inline?t('Вернуться к месяцу'):t('Не сейчас')}</button></div><p class="error" id="upsell-error" role="alert"></p>`;}
function upsell(tier,reason){$('#upsell-card').innerHTML=upsellCard(tier,reason,false);if(!$('#upsell-dialog').open)$('#upsell-dialog').showModal();}
addEventListener('calemday:upsell',e=>upsell(e.detail.tier,e.detail.reason));
document.addEventListener('click',e=>{if(e.target.closest('[data-login-pay]')){$('#upsell-dialog').close();openLogin();return;}const b=e.target.closest('[data-pay-plan]');if(b&&!b.disabled){pay(b.dataset.payPlan,b);return;}if(e.target.closest('[data-upsell-close]')){if($('#upsell-dialog').open)$('#upsell-dialog').close();else zoom?.setLevel('month');}});
$('#upsell-dialog').addEventListener('click',e=>{if(e.target===e.currentTarget)e.currentTarget.close();});
function zoomAccess(level){return features()[level];}
function paintSwitch(){document.querySelectorAll('[data-view-switch] [data-level]').forEach(b=>{const a=b.dataset.level==='month'?'open':zoomAccess(b.dataset.level);b.hidden=a==='hidden';b.classList.toggle('locked',a==='locked');});}
addEventListener('calemday:plan',()=>{paintSwitch();paintPlans();if(zoom&&zoom.level!=='month'){if(zoomAccess(zoom.level)==='hidden')zoom.setLevel('month');else zoom.head();}if(!$('#account-view').hidden)accountExtras();});
// Connect to AI: address of the MCP server for Claude, ChatGPT, Cursor (see supabase/functions/calemday-mcp).
{const card=$('#mcp-card');if(!config.mcpUrl)card.hidden=true;else{$('#mcp-url').value=config.mcpUrl;$('#mcp-copy').onclick=async e=>{const b=e.currentTarget;try{await navigator.clipboard.writeText(config.mcpUrl);}catch{$('#mcp-url').select();document.execCommand?.('copy');}b.textContent=t('Скопировано');setTimeout(()=>{b.textContent=t('Скопировать');},1600);};}}
$('#account-open').onclick=account;$('#save-name').onclick=()=>{try{localStorage.setItem('calemday.name',$('#display-name').value.trim());notice(t('Имя сохранено на этом устройстве'));account();}catch{notice(t('Не удалось сохранить имя'));}};
$('#export').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(events,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='calemday-events.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
// Full-page sign-in at #login, styled after SuperTable's login screen; same Supabase email/password.
function authMessage(error){const m=String(error?.message||error||'');if(/invalid login/i.test(m))return t('Проверьте адрес почты и пароль.');if(/email not confirmed/i.test(m))return t('Подтвердите почту по ссылке из письма SuperTable, затем войдите.');if(/rate limit|too many/i.test(m))return t('Слишком много попыток. Подождите немного и попробуйте снова.');if(/fetch|network|import|module/i.test(m))return t('Нет соединения с сервером входа. Проверьте интернет и попробуйте снова.');return m||t('Не удалось войти.');}
const guestKey='calemday.guest';
function isGuest(){try{return sessionStorage.getItem(guestKey)==='1';}catch{return false;}}
// Signed-out visitors see the landing page unless they chose to try the calendar without an account.
function syncRoute(){const login=location.hash==='#login'&&!user,landing=!login&&!user&&!isGuest()&&!store.hasStoredSession();const wasLanding=document.body.classList.contains('landing-open');$('#landing-view').hidden=!landing;document.body.classList.toggle('landing-open',landing);$('#login-view').hidden=!login;document.body.classList.toggle('login-open',login);if(login||landing){menu(false);$('#search-results').hidden=true;$('#global-search').setAttribute('aria-expanded','false');}if(login){$('#auth-error').textContent='';setTimeout(()=>$('#login-email').focus(),0);}else if(location.hash==='#login'){history.replaceState(null,'',location.pathname+location.search);}if(!login&&!landing&&(wasLanding||document.body.dataset.routed!=='1'))requestAnimationFrame(scrollToMonth);document.body.dataset.routed='1';}
function openLogin(){if(location.hash!=='#login'){history.pushState({login:true},'','#login');}syncRoute();}
function closeLogin(){if(history.state?.login)history.back();else{history.replaceState(null,'',location.pathname+location.search);syncRoute();}}
window.addEventListener('popstate',syncRoute);window.addEventListener('hashchange',syncRoute);
$('#login-open').onclick=()=>user?account():openLogin();
$('#login-back').onclick=closeLogin;
document.querySelectorAll('[data-login]').forEach(b=>b.onclick=openLogin);
// The whole plan card on the landing page acts like its button.
document.querySelectorAll('.landing-plans article').forEach(card=>card.addEventListener('click',e=>{if(!e.target.closest('.plan-cta'))card.querySelector('.plan-cta')?.click();}));
document.querySelectorAll('[data-guest]').forEach(b=>b.onclick=()=>{try{sessionStorage.setItem(guestKey,'1');}catch{}syncRoute();scrollTo(0,0);});
$('#login-home').onclick=e=>{e.preventDefault();closeLogin();};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#login-view').hidden)closeLogin();});
$('.password-toggle').onclick=e=>{const input=$('#login-password'),b=e.currentTarget,visible=input.type==='password';input.type=visible?'text':'password';b.setAttribute('aria-pressed',String(visible));b.setAttribute('aria-label',visible?t('Скрыть пароль'):t('Показать пароль'));input.focus();};
$('#auth-form').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,b=$('#login-submit');if(b.disabled)return;b.disabled=true;b.textContent=t('Входим…');$('#auth-error').textContent='';try{const s=await store.login(f.elements.email.value.trim(),f.elements.password.value);user=s.user;events=[];f.reset();$('#login-password').type='password';history.replaceState(null,'',location.pathname+location.search);syncRoute();render();try{await reload();await refreshPlan();}catch(error){notice(error.message);}
 // After sign-in the calendar opens; the account page only on request.
 scrollTo(0,0);requestAnimationFrame(scrollToMonth);}catch(error){$('#auth-error').textContent=authMessage(error);}finally{b.disabled=false;b.textContent=t('Войти');}};
$('#logout').onclick=async()=>{try{await store.logout();user=null;stDebts=[];stCache.clear();setPlan('free');await reload();$('#account-view').hidden=true;$('#calendar-view').hidden=false;document.body.classList.remove('account-open');syncRoute();}catch(error){notice(error.message);}};
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
applyStatic(document);mountPrefs();
// The browser bar / status bar takes the header colour of the current theme (and the page colour on the landing).
function themeColor(){const m=document.querySelector('meta[name=theme-color]');const el=document.body.classList.contains('landing-open')?document.body:document.querySelector('header');const c=el&&getComputedStyle(el).backgroundColor;if(m&&c&&c!=='rgba(0, 0, 0, 0)')m.content=c;}
new MutationObserver(()=>requestAnimationFrame(themeColor)).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme','class']});new MutationObserver(()=>requestAnimationFrame(themeColor)).observe(document.body,{attributes:true,attributeFilter:['class']});requestAnimationFrame(themeColor);
registerApp();mountInstall();offerLater(()=>!!user&&!$('#calendar-view').hidden&&!document.querySelector('dialog[open]'));document.documentElement.classList.remove('i18n-pending');
render();scrollToMonth();syncRoute();paintSwitch();
// The week view edits events straight away: the list changes at once, the returned function saves it.
let paintTimer;const paintSoon=()=>{clearTimeout(paintTimer);paintTimer=setTimeout(render,250);};
week=mountWeek({view:$('#week-view'),host:{user:()=>user,events:()=>events,dayItems:onDate,ownCount:(date,exceptId)=>ownOn(date).filter(e=>e.id!==exceptId).length,perDay:()=>features().perDay,reload,openDay,notice,upsell:()=>upsell('calemday','day'),
 save:event=>{validate(event);const owner=user;events=events.filter(e=>e.id!==event.id).concat(event);paintSoon();return ()=>store.save(event,owner?events:store.localEvents(),owner);},
 remove:id=>{const owner=user;events=events.filter(e=>e.id!==id);paintSoon();return ()=>store.remove(id,owner?events:store.localEvents(),owner);},
 weekChanged:y=>{const s=$('#year');if(![...s.options].some(o=>Number(o.value)===y))s.add(new Option(y,y));s.value=y;}}});
week.view=$('#week-view');
let routed=false;const rememberLevel=level=>{if(routed)try{localStorage.setItem('calemday.view',level==='week'?'week':'month');}catch{}};
zoom=mountZoom({week,onLevel:rememberLevel,access:zoomAccess,onLocked:level=>{const box=$('#zoom-view .zoom-lock');box.innerHTML=`<div class="upsell-card">${upsellCard(level==='year'?'calemday':'bundle',level,true)}</div>`;box.hidden=false;},root:$('#calendar-view'),board:$('#board-stage'),getCenter:()=>centerMonth,goTo:goToMonth,marked:markedDays,canGesture:()=>!document.querySelector('dialog[open]')&&!$('#calendar-view').hidden&&$('#account-view').hidden&&!document.body.classList.contains('landing-open')&&!document.body.classList.contains('login-open')});try{await reload();}catch(error){notice(error.message);}
// Whoever left in the week view comes back to it.
routed=true;try{if(localStorage.getItem('calemday.view')==='week')zoom.setLevel('week');}catch{}
// Local use never depends on the CDN or on Supabase availability.
const paidReturn=location.hash==='#paid';if(paidReturn)history.replaceState(null,'',location.pathname+location.search);
try{if(store.hasStoredSession()){const s=await store.session();user=s?.user||null;events=[];render();syncRoute();await reload();await refreshPlan();}}catch(error){notice(error.message);}finally{if(!user)syncRoute();}
if(paidReturn&&user){account();notice(t('Спасибо! Оплата обрабатывается, тариф включится в течение минуты.'));const before=planUntil()?.getTime()??0;let polls=0;const poll=setInterval(async()=>{polls++;await refreshPlan();if(polls>=15||(planUntil()?.getTime()??0)>before){clearInterval(poll);if((planUntil()?.getTime()??0)>before)notice(t('Тариф включён. Спасибо!'));}},4000);}
window.addEventListener('storage',e=>{if(e.key==='calemday.events.v1'&&!user)reload().catch(error=>notice(error.message));});
setInterval(()=>{if(!$('#event-dialog').open){render();week.tick();}},60000);

// Spotlight-style search stays local to the active calendar/account.
let searchResults=[],activeResult=0;
const searchInput=$('#global-search'),searchPanel=$('#search-results');
function hideSearch(){searchPanel.hidden=true;searchInput.setAttribute('aria-expanded','false');searchInput.removeAttribute('aria-activedescendant');}
function paintSearch(){searchPanel.innerHTML=searchResults.length?searchResults.map((r,i)=>`<button role="option" id="search-result-${i}" aria-selected="${i===activeResult}" data-result="${i}" class="search-result ${r.type==='month'?'month-result':r.type}"><span class="search-icon">${r.type==='month'?'▦':'✓'}</span><span><strong>${esc(r.title)}</strong><small>${esc(r.detail)}</small></span></button>`).join(''):'<p class="search-empty">'+t('Ничего не найдено')+'</p>';searchPanel.hidden=false;searchInput.setAttribute('aria-expanded','true');if(searchResults.length)searchInput.setAttribute('aria-activedescendant','search-result-'+activeResult);else searchInput.removeAttribute('aria-activedescendant');}
function search(){const q=searchInput.value.trim().toLocaleLowerCase('ru').replaceAll('ё','е');if(!q){hideSearch();return;}const matches=text=>q.split(/\s+/).every(token=>text.toLocaleLowerCase('ru').replaceAll('ё','е').includes(token));
 const foundMonths=Array.from({length:60},(_,i)=>i-24).map(m=>{const d=new Date(year,m,1);return {type:'month',month:m,title:monthNames[d.getMonth()]+' '+d.getFullYear(),detail:t('Перейти к месяцу')};}).filter(r=>matches(r.title));
 const foundEvents=events.filter(e=>matches(e.title+' '+(e.notes||'')+' '+e.date+' '+monthNames[parse(e.date).getMonth()]+' '+(e.start_time||''))).map(e=>({type:'event',id:e.id,date:e.date,title:e.title,detail:parse(e.date).toLocaleDateString(locale,{day:'numeric',month:'long',year:'numeric'})+(e.start_time?' · '+e.start_time.slice(0,5):'')+(e.repeat!=='none'?' · '+t('Повторяется'):'')}));
 searchResults=[...foundMonths,...foundEvents];activeResult=0;paintSearch();}
function chooseResult(index){const r=searchResults[index];if(!r)return;document.body.classList.remove('search-open');const inWeek=zoom?.level==='week'&&r.type==='event';if(!inWeek)zoom?.reset();hideSearch();menu(false);$('#account-view').hidden=true;$('#calendar-view').hidden=false;document.body.classList.remove('account-open');if(r.type==='month')move(r.month);else if(inWeek){week.goTo(r.date);openDay(r.date,r.id);}else {const d=parse(r.date);if(d.getFullYear()<year-2||d.getFullYear()>year+2)year=d.getFullYear();if(![...$('#year').options].some(o=>Number(o.value)===year))$('#year').add(new Option(year,year));month=(d.getFullYear()-year)*12+d.getMonth();render();scrollToMonth();openDay(r.date,r.id);}searchInput.value='';}
// Phones: the search field hides behind an icon in the header and opens over it.
function searchOpen(on){document.body.classList.toggle('search-open',on);$('#search-toggle').setAttribute('aria-expanded',String(on));if(on)setTimeout(()=>searchInput.focus(),0);else{searchInput.value='';hideSearch();}}
$('#search-toggle').onclick=()=>searchOpen(!document.body.classList.contains('search-open'));
searchInput.addEventListener('blur',()=>setTimeout(()=>{if(document.body.classList.contains('search-open')&&!searchInput.value.trim()&&!document.activeElement?.closest('.global-search'))searchOpen(false);},150));
searchInput.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('search-open'))searchOpen(false);});
searchInput.addEventListener('input',search);searchInput.addEventListener('focus',()=>{if(searchInput.value.trim())search();});
searchInput.addEventListener('keydown',e=>{if(e.key==='Escape'){hideSearch();return;}if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(!searchResults.length)return;activeResult=(activeResult+(e.key==='ArrowDown'?1:-1)+searchResults.length)%searchResults.length;paintSearch();$('#search-result-'+activeResult)?.scrollIntoView({block:'nearest'});}if(e.key==='Enter'){e.preventDefault();if(!searchPanel.hidden)chooseResult(activeResult);}});
searchPanel.addEventListener('click',e=>{const b=e.target.closest('[data-result]');if(b)chooseResult(Number(b.dataset.result));});
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.global-search'))hideSearch();});
document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();searchInput.focus();searchInput.select();}});

function updateWeekdays(){
 // Runs on every scroll frame, so it reads all geometry first (offsets, one layout) and writes after,
 // and only touches columns whose value changed: no layout thrash while swiping on a phone.
 const board=$('#board'),width=board.clientWidth;
 if(!width)return;
 const left=board.scrollLeft,center=left+44+(width-44)/2,edge=left+44;
 let closest=null,distance=Infinity;const marks=[];
 for(const column of board.querySelectorAll('[data-month-column]')){const w=column.offsetWidth;if(!w)continue;const x=column.offsetLeft,d=Math.abs(x+w/2-center);if(d<distance){distance=d;closest=column;}if(x+w>=left&&x<=left+width)marks.push([column,Math.max(0,Math.min(1,(x-edge-6)/160)).toFixed(3)]);}
 // Per-column day labels fade out as the column reaches the sticky date rail on the left.
 for(const [column,v] of marks)if(column.dataset.mark!==v){column.dataset.mark=v;column.style.setProperty('--mark',v);}
 if(!closest)return;
 const offset=Number(closest.dataset.monthColumn),date=new Date(year,offset,1,12),days=new Date(year,offset+1,0).getDate();
 centerMonth={y:date.getFullYear(),m:date.getMonth()};const label=monthNames[date.getMonth()]+' '+date.getFullYear();
 $('.date-rail').setAttribute('aria-label',t('Дни недели: ')+label);$('.date-rail h2').title=label;
 document.querySelectorAll('[data-rail-day]').forEach(row=>{const day=Number(row.dataset.railDay),valid=day<=days;const wd=valid?new Date(year,offset,day,12).getDay():-1;row.querySelector('small').textContent=valid?weekdaysShort[wd]:'';row.classList.toggle('rail-weekend',wd===0||wd===6);row.title=valid?day+' '+label:'';});
}
let weekdaysFrame;
$('#board').addEventListener('scroll',()=>{cancelAnimationFrame(weekdaysFrame);weekdaysFrame=requestAnimationFrame(updateWeekdays);},{passive:true});
requestAnimationFrame(updateWeekdays);

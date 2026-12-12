import { config } from './config.js';
import { cookieStorage, onSharedDomain, SHARED_KEY } from './shared-session.js';
const localKey='calemday.events.v1';
// On *.supertable.day the session lives in a shared cookie; elsewhere (local dev) in localStorage.
const shared=onSharedDomain();
const authKey=shared?SHARED_KEY:'calemday.auth.v1';
const authStorage=shared?cookieStorage():globalThis.localStorage;
let client;
export async function api() {
  if(!client) {
    const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.8/+esm');
    client=createClient(config.supabaseUrl,config.supabasePublishableKey,{auth:{storageKey:authKey,storage:authStorage,detectSessionInUrl:false},db:{schema:'calemday'}});
  }
  return client;
}
export const cloudEnabled=config.cloudEnabled;
export const sharedSession=shared;
// Cheap check so the Supabase SDK is only downloaded when a session may exist.
export function hasStoredSession() { try { return Boolean(authStorage.getItem(authKey)); } catch { return false; } }
export async function session() { const {data,error}=await (await api()).auth.getSession(); if(error) throw error; return data.session; }
export async function login(email,password) { const {data,error}=await (await api()).auth.signInWithPassword({email,password}); if(error) throw error; return data.session; }
export async function logout() { const {error}=await (await api()).auth.signOut({scope:'local'}); if(error) throw error; }
const cloudError=error=>/DAY_LIMIT/.test(error?.message||'')?Error('DAY_LIMIT'):/schema|PGRST106|does not exist/i.test(error?.message||'')?Error('Облако Calemday ещё не подключено в Supabase. Попробуйте позже.'):error;
const fields=({id,title,date,start_time,end_time,repeat,until,color,notes})=>({id,title,date,start_time,end_time,repeat,until,color,notes:notes??''});
export function localEvents() { const rows=JSON.parse(localStorage.getItem(localKey)||'[]'); if(!Array.isArray(rows)) throw Error('Локальные данные повреждены.'); return rows; }
export async function load(user) {
  if(!user) return localEvents();
  if(!cloudEnabled) throw Error('Облачное хранение ещё не подключено. Выйдите, чтобы использовать локальный календарь.');
  const rows=[];
  for(let from=0;;from+=1000){const {data,error}=await (await api()).from('events').select('id,title,date,start_time,end_time,repeat,until,color,notes').order('id').range(from,from+999);if(error)throw cloudError(error);rows.push(...data.map(e=>({...e,start_time:e.start_time?.slice(0,5)??null,end_time:e.end_time?.slice(0,5)??null})));if(data.length<1000)return rows;}
}
export async function save(event,events,user) {
  if(!user){const rows=events.filter(e=>e.id!==event.id).concat(event);localStorage.setItem(localKey,JSON.stringify(rows));return;}
  if(!cloudEnabled) throw Error('Облачное хранение ещё не подключено.');
  const {error}=await (await api()).from('events').upsert({...fields(event),user_id:user.id});if(error)throw cloudError(error);
}
export async function remove(id,events,user) {
  if(!user){localStorage.setItem(localKey,JSON.stringify(events.filter(e=>e.id!==id)));return;}
  const {error}=await (await api()).from('events').delete().eq('id',id).eq('user_id',user.id);if(error)throw cloudError(error);
}
// Saves many new events at once (calendar import): one request per 500 rows in the cloud.
export async function saveMany(rows,events,user) {
  if(!rows.length)return 0;
  if(!user){localStorage.setItem(localKey,JSON.stringify(events.concat(rows)));return rows.length;}
  if(!cloudEnabled) throw Error('Облачное хранение ещё не подключено.');
  for(let i=0;i<rows.length;i+=500){const {error}=await (await api()).from('events').insert(rows.slice(i,i+500).map(e=>({...fields(e),user_id:user.id})));if(error)throw cloudError(error);}
  return rows.length;
}
// Copies events kept in this browser into the account, then clears the local copy.
export async function importLocal(user) {
  const rows=localEvents();if(!rows.length)return 0;
  const {error}=await (await api()).from('events').upsert(rows.map(e=>({...fields(e),user_id:user.id})));if(error)throw cloudError(error);
  localStorage.removeItem(localKey);return rows.length;
}
// "Calemday + SuperTable" plan; false when no plan row exists or it has expired.
// Finik payment for a Calemday plan ('calemday' or 'bundle'): returns the payment page URL.
export async function checkout(plan,lang) {
  const client=await api();const {data,error}=await client.functions.invoke('calemday-checkout',{body:{plan,lang}});
  if(!error&&data?.url)return data.url;
  let code='';try{code=(await error?.context?.json())?.error||'';}catch{}
  throw Error(code==='NO_ACCOUNT'?'Сначала откройте SuperTable один раз под этим аккаунтом, затем повторите оплату.':code==='RATE_LIMIT'?'Слишком много попыток. Подождите несколько минут.':'Не удалось открыть оплату Finik. Попробуйте позже.');
}
// {plan:'free'|'calemday'|'bundle', until: Date|null (null with a paid plan: no end date)}
export async function myPlan() { const {data,error}=await (await api()).rpc('my_plan'); if(error) throw cloudError(error); return {plan:data?.plan||'free',until:data?.valid_until?new Date(data.valid_until):null}; }
// SuperTable planned orders and regular payments (Calemday + SuperTable only; empty otherwise).
export async function supertableDebts() { const {data,error}=await (await api()).rpc('supertable_debts'); if(error) throw cloudError(error); return Array.isArray(data)?data:[]; }
export async function hasBundle() { const {data,error}=await (await api()).rpc('has_bundle'); if(error) throw cloudError(error); return data===true; }

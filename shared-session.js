// One sign-in for every site on *.supertable.day.
// Supabase keeps its session in this cookie store instead of localStorage, so
// supertable.day and calem.supertable.day read the same session. Cookies are
// limited to ~4 KB each, so the value is split into numbered chunks.
// SuperTable must use this same file and SHARED_KEY for the sign-in to be shared.
export const SHARED_DOMAIN='supertable.day';
export const SHARED_KEY='supertable-auth';
const CHUNK=3000, MAX_AGE=60*60*24*180;
export function onSharedDomain(host=globalThis.location?.hostname||''){return host===SHARED_DOMAIN||host.endsWith('.'+SHARED_DOMAIN);}
export function cookieStorage(doc=globalThis.document,domain=SHARED_DOMAIN){
  const jar=()=>Object.fromEntries(doc.cookie.split(';').map(c=>c.trim()).filter(Boolean).map(c=>{const i=c.indexOf('=');return [c.slice(0,i),c.slice(i+1)];}));
  const write=(name,value,maxAge)=>{doc.cookie=`${name}=${value}; Domain=${domain}; Path=/; Max-Age=${maxAge}; SameSite=Lax; Secure`;};
  const store={
    getItem(key){const all=jar();let value='';for(let i=0;all[`${key}.${i}`]!==undefined;i++)value+=all[`${key}.${i}`];if(!value)return null;try{return decodeURIComponent(value);}catch{return null;}},
    setItem(key,value){store.removeItem(key);const encoded=encodeURIComponent(value);for(let i=0;i*CHUNK<encoded.length;i++)write(`${key}.${i}`,encoded.slice(i*CHUNK,(i+1)*CHUNK),MAX_AGE);},
    removeItem(key){for(const name of Object.keys(jar()))if(name.startsWith(`${key}.`)&&/^\d+$/.test(name.slice(key.length+1)))write(name,'',0);},
  };
  return store;
}

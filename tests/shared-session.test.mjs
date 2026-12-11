import {test} from 'node:test';import assert from 'node:assert/strict';import {cookieStorage,onSharedDomain} from '../shared-session.js';
// Minimal browser cookie jar: honours Max-Age=0 and records attributes.
function fakeDocument(){const jar=new Map(),attrs=[];return {attrs,jar,get cookie(){return [...jar].map(([k,v])=>`${k}=${v}`).join('; ');},set cookie(s){attrs.push(s);const [pair,...rest]=s.split(';').map(x=>x.trim());const i=pair.indexOf('=');const name=pair.slice(0,i),value=pair.slice(i+1);if(rest.includes('Max-Age=0'))jar.delete(name);else{assert.ok(`${name}=${value}`.length<4096,'cookie under 4 KB');jar.set(name,value);}}};}
test('shared domain detection',()=>{assert.ok(onSharedDomain('supertable.day'));assert.ok(onSharedDomain('calem.supertable.day'));assert.ok(!onSharedDomain('127.0.0.1'));assert.ok(!onSharedDomain('evilsupertable.day'));});
test('large sessions round-trip through chunked cookies and are removed cleanly',()=>{
  const doc=fakeDocument(),store=cookieStorage(doc);const session=JSON.stringify({access_token:'x'.repeat(5000),user:{email:'ж@example.com',note:'; = %'}});
  store.setItem('supertable-auth',session);assert.ok(doc.jar.size>=2);assert.equal(store.getItem('supertable-auth'),session);
  assert.ok(doc.attrs.every(a=>a.includes('Domain=supertable.day')&&a.includes('Secure')&&a.includes('SameSite=Lax')));
  store.setItem('supertable-auth','short');assert.equal(doc.jar.size,1,'old chunks removed');assert.equal(store.getItem('supertable-auth'),'short');
  doc.cookie='supertable-auth-code-verifier.0=keep; Max-Age=60';store.removeItem('supertable-auth');assert.equal(store.getItem('supertable-auth'),null);assert.ok(doc.jar.has('supertable-auth-code-verifier.0'));
});

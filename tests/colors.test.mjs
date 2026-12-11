import {test} from 'node:test';import assert from 'node:assert/strict';import {eventColors,PALETTE} from '../colors.js';
const rows=n=>Array.from({length:n},(_,i)=>({id:'event-'+i}));
test('no color repeats within a day of up to eleven events',()=>{for(const day of ['2026-12-01','2026-12-02','2027-02-28']){const c=eventColors(rows(11),day);assert.equal(new Set([...c.values()].map(x=>x.name)).size,11);}});
test('colors are stable for the same day',()=>{assert.deepEqual(eventColors(rows(5),'2026-12-11'),eventColors(rows(5),'2026-12-11'));});
test('neighbouring days never repeat the first color or the order',()=>{const one=[{id:'daily-standup'},{id:'gym'}];for(let d=1;d<31;d++){const a=[...eventColors(one,`2026-12-${String(d).padStart(2,'0')}`).values()].map(x=>x.name),b=[...eventColors(one,`2026-12-${String(d+1).padStart(2,'0')}`).values()].map(x=>x.name);assert.notEqual(a[0],b[0]);assert.notDeepEqual(a,b);}});
test('palette is varied with readable text',()=>{assert.ok(PALETTE.length>=10);assert.ok(PALETTE.filter(p=>p.name==='lavender').length===1);for(const p of PALETTE){assert.match(p.bg,/^#[0-9a-f]{6}$/);assert.match(p.ink,/^#[0-9a-f]{6}$/);}});

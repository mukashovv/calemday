import {test} from 'node:test';import assert from 'node:assert/strict';import {mondayOf,addDays,sortDay,findMark,isOverdue} from '../week.js';
test('weeks start on Monday, also across a year boundary',()=>{assert.equal(mondayOf('2026-12-27'),'2026-12-21');assert.equal(mondayOf('2026-12-21'),'2026-12-21');assert.equal(mondayOf('2027-01-01'),'2026-12-28');assert.equal(addDays('2026-12-31',1),'2027-01-01');});
test('a day shows timed events, then untimed, then items in the order they were placed',()=>{
 const pos={d:2,e:1};assert.deepEqual(sortDay([{id:'a'},{id:'d'},{id:'b',start_time:'12:00'},{id:'e',start_time:'08:00'},{id:'c',start_time:'09:00'}],e=>pos[e.id]).map(e=>e.id),['c','b','a','e','d']);});
test('a one-off event keeps its mark when moved, a repeating one is ticked per day',()=>{
 const marks=[{event_id:'x',day:'2026-12-01',done:true}];
 assert.ok(findMark(marks,{id:'x',repeat:'none'},'2026-12-05').done);assert.equal(findMark(marks,{id:'x',repeat:'daily'},'2026-12-05'),undefined);assert.ok(findMark(marks,{id:'x',repeat:'daily'},'2026-12-01').done);});
test('only unfinished tasks typed in the week view move on to today',()=>{
 const e={repeat:'none',start_time:null,date:'2026-12-20'},today='2026-12-22';
 assert.equal(isOverdue(e,{task:true},today),true);assert.equal(isOverdue(e,undefined,today),false,'ordinary calendar event');assert.equal(isOverdue(e,{task:true,done:true},today),false);
 assert.equal(isOverdue({...e,start_time:'10:00'},{task:true},today),false);assert.equal(isOverdue({...e,repeat:'daily'},{task:true},today),false);assert.equal(isOverdue({...e,date:today},{task:true},today),false);});

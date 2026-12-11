import {test} from 'node:test';import assert from 'node:assert/strict';import {detect} from '../i18n.js';
test('CIS time zones and browser regions default to Russian, others to English',()=>{
  assert.equal(detect({timeZone:'Asia/Bishkek',languages:['en-US']}),'ru');
  assert.equal(detect({timeZone:'Europe/Moscow',languages:['de-DE']}),'ru');
  assert.equal(detect({timeZone:'Asia/Almaty',languages:['en']}),'ru');
  assert.equal(detect({timeZone:'Europe/Berlin',languages:['ru-DE']}),'ru','Russian-language browser');
  assert.equal(detect({timeZone:'UTC',languages:['en-KZ']}),'ru','CIS region tag');
  assert.equal(detect({timeZone:'America/New_York',languages:['en-US']}),'en');
  assert.equal(detect({timeZone:'Europe/Kyiv',languages:['uk-UA']}),'en');
  assert.equal(detect({timeZone:'Europe/Berlin',languages:['de-DE']}),'en');
});
test('a saved choice always wins',()=>{assert.equal(detect({stored:'en',timeZone:'Asia/Bishkek',languages:['ru-RU']}),'en');assert.equal(detect({stored:'ru',timeZone:'America/New_York',languages:['en-US']}),'ru');});

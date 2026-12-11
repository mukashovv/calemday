import {test} from 'node:test';import assert from 'node:assert/strict';import {deflateRawSync} from 'node:zlib';
import {parseICS,toCalemday,withoutDuplicates,unzipIcs} from '../ics.js';
process.env.TZ='Asia/Bishkek';
const ics=['BEGIN:VCALENDAR','VERSION:2.0',
'BEGIN:VEVENT','UID:a1','DTSTART;VALUE=DATE:20261224','DTEND;VALUE=DATE:20261225','SUMMARY:Рождество\\, ёлка','DESCRIPTION:Строка 1\\nСтрока 2','END:VEVENT',
'BEGIN:VEVENT','UID:a2','DTSTART:20261211T040000Z','DTEND:20261211T053000Z','SUMMARY:Созвон','LOCATION:Zoom','BEGIN:VALARM','ACTION:DISPLAY','SUMMARY:Напоминание','END:VALARM','END:VEVENT',
'BEGIN:VEVENT','UID:a3','DTSTART;TZID=Europe/Moscow:20261212T090000','DTEND;TZID=Europe/Moscow:20261212T100000','SUMMARY:Утро в Мос','\tкве','RRULE:FREQ=WEEKLY;UNTIL=20270301T000000Z','END:VEVENT',
'BEGIN:VEVENT','UID:a4','DTSTART;VALUE=DATE:19900315','SUMMARY:День рождения','RRULE:FREQ=YEARLY','END:VEVENT',
'BEGIN:VEVENT','UID:a5','DTSTART:20261201T100000','SUMMARY:Пять раз','RRULE:FREQ=DAILY;COUNT=5','END:VEVENT',
'BEGIN:VEVENT','UID:a6','DTSTART:20261201T100000','SUMMARY:Пн и Ср','RRULE:FREQ=WEEKLY;BYDAY=MO,WE','END:VEVENT',
'BEGIN:VEVENT','UID:a7','DTSTART:20261202T100000','SUMMARY:Отменено','STATUS:CANCELLED','END:VEVENT',
'BEGIN:VEVENT','UID:a3','RECURRENCE-ID;TZID=Europe/Moscow:20261219T090000','DTSTART;TZID=Europe/Moscow:20261219T110000','SUMMARY:Перенос','END:VEVENT',
'END:VCALENDAR'].join('\r\n');
test('parses Google Calendar events',()=>{
  const {events,skipped,simplified}=toCalemday(parseICS(ics));
  assert.equal(events.length,6);assert.equal(skipped,2);assert.equal(simplified,1);
  const [xmas,call,morning,bday,five,twice]=events;
  assert.deepEqual([xmas.title,xmas.date,xmas.start_time,xmas.notes],['Рождество, ёлка','2026-12-24',null,'Строка 1\nСтрока 2']);
  assert.deepEqual([call.date,call.start_time,call.end_time,call.notes],['2026-12-11','10:00','11:30','Zoom']);
  assert.deepEqual([morning.title,morning.start_time,morning.end_time,morning.repeat,morning.until],['Утро в Москве','12:00','13:00','weekly','2027-03-01']);
  assert.deepEqual([bday.repeat,bday.date,bday.until],['yearly','1990-03-15',null]);
  assert.deepEqual([five.repeat,five.until],['daily','2026-12-05']);
  assert.equal(twice.repeat,'none');
});
test('skips duplicates already in the calendar',()=>{
  const {events}=toCalemday(parseICS(ics));
  const fresh=withoutDuplicates(events,[{title:'созвон',date:'2026-12-11',start_time:'10:00'}]);
  assert.equal(fresh.length,5);assert.ok(!fresh.some(e=>e.title==='Созвон'));
});
test('reads the .zip Google exports',async()=>{
  const name=Buffer.from('me@gmail.com.ics'),data=Buffer.from(ics),packed=deflateRawSync(data);
  const local=Buffer.alloc(30);local.writeUInt32LE(0x04034b50,0);local.writeUInt16LE(8,8);local.writeUInt32LE(packed.length,18);local.writeUInt32LE(data.length,22);local.writeUInt16LE(name.length,26);
  const central=Buffer.alloc(46);central.writeUInt32LE(0x02014b50,0);central.writeUInt16LE(8,10);central.writeUInt32LE(packed.length,20);central.writeUInt32LE(data.length,24);central.writeUInt16LE(name.length,28);central.writeUInt32LE(0,42);
  const cdOffset=30+name.length+packed.length;const end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(1,8);end.writeUInt16LE(1,10);end.writeUInt32LE(46+name.length,12);end.writeUInt32LE(cdOffset,16);
  const zip=Buffer.concat([local,name,packed,central,name,end]);
  const texts=await unzipIcs(zip.buffer.slice(zip.byteOffset,zip.byteOffset+zip.length));
  assert.equal(texts.length,1);assert.equal(toCalemday(parseICS(texts[0])).events.length,6);
});

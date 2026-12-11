// Google Calendar import: reads an .ics file (or the .zip Google exports) into Calemday events.
// Runs fully in the browser; nothing is sent anywhere until the person confirms the import.

import {t} from './i18n.js';

const pad = n => String(n).padStart(2, '0');
const dateKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const timeKey = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

// ---- zip (Google exports calendars as a .zip of .ics files) ----
export async function unzipIcs(buffer) {
  const bytes = new Uint8Array(buffer), view = new DataView(buffer), out = [];
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65558); i--) if (view.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) throw Error(t('Не удалось открыть архив.'));
  let p = view.getUint32(end + 16, true);
  const count = view.getUint16(end + 10, true);
  for (let n = 0; n < count; n++) {
    if (view.getUint32(p, true) !== 0x02014b50) break;
    const method = view.getUint16(p + 10, true), size = view.getUint32(p + 20, true);
    const nameLength = view.getUint16(p + 28, true), extra = view.getUint16(p + 30, true), comment = view.getUint16(p + 32, true);
    const offset = view.getUint32(p + 42, true), name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLength));
    p += 46 + nameLength + extra + comment;
    if (!/\.ics$/i.test(name)) continue;
    const start = offset + 30 + view.getUint16(offset + 26, true) + view.getUint16(offset + 28, true);
    const data = bytes.subarray(start, start + size);
    if (method === 0) out.push(new TextDecoder().decode(data));
    else if (method === 8) out.push(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text());
  }
  if (!out.length) throw Error(t('В архиве нет файлов календаря (.ics).'));
  return out;
}

export async function readCalendarFile(file) {
  const buffer = await file.arrayBuffer(), head = new Uint8Array(buffer, 0, 2);
  if (head[0] === 0x50 && head[1] === 0x4b) return unzipIcs(buffer);
  return [new TextDecoder().decode(buffer)];
}

// ---- time zones ----
function zoneOffset(utcMs, zone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'})
    .formatToParts(new Date(utcMs)).map(p => [p.type, p.value]));
  return Date.UTC(+parts.year, parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second) - utcMs;
}
function zonedToDate(y, mo, d, h, mi, s, zone) {
  const wall = Date.UTC(y, mo - 1, d, h, mi, s);
  try {
    let utc = wall - zoneOffset(wall, zone);
    utc = wall - zoneOffset(utc, zone);
    return new Date(utc);
  } catch { return new Date(y, mo - 1, d, h, mi, s); } // unknown zone: treat as local time
}

// Returns {date: Date (local), allDay}
function parseStamp(value, params = {}) {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(value.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi, s, z] = m;
  if (h === undefined || params.VALUE === 'DATE') return {date: new Date(+y, mo - 1, +d, 12), allDay: true};
  if (z) return {date: new Date(Date.UTC(+y, mo - 1, +d, +h, +mi, +(s || 0))), allDay: false};
  if (params.TZID) return {date: zonedToDate(+y, +mo, +d, +h, +mi, +(s || 0), params.TZID.replace(/^"|"$/g, '')), allDay: false};
  return {date: new Date(+y, mo - 1, +d, +h, +mi, +(s || 0)), allDay: false};
}

const unescape = v => v.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');

// ---- parsing ----
export function parseICS(text) {
  const lines = text.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/);
  const events = [];
  let current = null, depth = 0;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { current = {}; depth = 0; continue; }
    if (!current) continue;
    if (/^BEGIN:/.test(line)) { depth++; continue; }
    if (/^END:/.test(line) && depth) { depth--; continue; }
    if (line === 'END:VEVENT') { events.push(current); current = null; continue; }
    if (depth) continue; // inside VALARM etc.
    const colon = line.search(/:(?=(?:[^"]*"[^"]*")*[^"]*$)/);
    if (colon < 0) continue;
    const [name, ...rawParams] = line.slice(0, colon).split(';'), value = line.slice(colon + 1);
    const params = Object.fromEntries(rawParams.map(p => p.split('=')).map(([k, v]) => [k.toUpperCase(), v]));
    current[name.toUpperCase()] = {value, params};
  }
  return events;
}

const FREQ = {DAILY: 'daily', WEEKLY: 'weekly', MONTHLY: 'monthly', YEARLY: 'yearly'};

// Turns parsed VEVENTs into Calemday events. Returns {events, skipped, simplified}.
export function toCalemday(vevents) {
  const seen = new Set(), events = [];
  let skipped = 0, simplified = 0;
  for (const v of vevents) {
    if (v['RECURRENCE-ID'] || /CANCELLED/i.test(v.STATUS?.value || '')) { skipped++; continue; }
    const start = v.DTSTART && parseStamp(v.DTSTART.value, v.DTSTART.params);
    if (!start) { skipped++; continue; }
    const uid = v.UID?.value || '';
    if (uid && seen.has(uid)) { skipped++; continue; }
    if (uid) seen.add(uid);
    const title = unescape(v.SUMMARY?.value || '').trim().slice(0, 200) || t('(без названия)');
    const notes = [unescape(v.DESCRIPTION?.value || ''), v.LOCATION?.value ? unescape(v.LOCATION.value) : ''].filter(Boolean).join('\n').trim().slice(0, 4000);
    const event = {title, date: dateKey(start.date), start_time: null, end_time: null, repeat: 'none', until: null, notes};
    if (!start.allDay) {
      event.start_time = timeKey(start.date);
      const end = v.DTEND && parseStamp(v.DTEND.value, v.DTEND.params);
      if (end && !end.allDay && dateKey(end.date) === event.date && timeKey(end.date) > event.start_time) event.end_time = timeKey(end.date);
    }
    const rule = v.RRULE?.value;
    if (rule) {
      const r = Object.fromEntries(rule.split(';').map(p => p.split('=')));
      const repeat = FREQ[r.FREQ];
      const plain = repeat && (!r.INTERVAL || r.INTERVAL === '1') && !r.BYSETPOS && !(r.BYDAY && r.BYDAY.includes(','));
      if (plain) {
        event.repeat = repeat;
        if (r.UNTIL) { const u = parseStamp(r.UNTIL, /T/.test(r.UNTIL) ? {} : {VALUE: 'DATE'}); if (u) event.until = dateKey(u.date); }
        else if (r.COUNT) {
          const n = Math.max(1, +r.COUNT) - 1, d = new Date(start.date);
          if (repeat === 'daily') d.setDate(d.getDate() + n);
          if (repeat === 'weekly') d.setDate(d.getDate() + 7 * n);
          if (repeat === 'monthly') d.setMonth(d.getMonth() + n);
          if (repeat === 'yearly') d.setFullYear(d.getFullYear() + n);
          event.until = dateKey(d);
        }
        if (event.until && event.until < event.date) event.until = event.date;
      } else simplified++;
    }
    events.push(event);
  }
  return {events, skipped, simplified};
}

// Skips events that already exist (same title, date and start time).
export function withoutDuplicates(incoming, existing) {
  const keyOf = e => `${e.title.trim().toLowerCase()}|${e.date}|${e.start_time || ''}`;
  const known = new Set(existing.map(keyOf));
  const fresh = [];
  for (const e of incoming) { const k = keyOf(e); if (!known.has(k)) { known.add(k); fresh.push(e); } }
  return fresh;
}

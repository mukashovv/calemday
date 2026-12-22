// Data that only the week view needs: "done" marks and order for each day, and the "Someday" list.
// Kept apart from events, so the month view, import and MCP keep working without it.
// Cloud tables: supabase/migrations/20261222120000_calemday_week.sql. Until they exist (or for guests)
// everything stays in this browser; it moves to the cloud by itself once the tables appear.
import {api, cloudEnabled} from './store.js';
import {config} from './config.js';
const PREFIX = 'calemday.week.v1';
const localKey = user => user ? PREFIX + '.' + user.id : PREFIX;
const empty = () => ({marks: [], someday: []});
const MARK = ({event_id, day, done, task, position}) => ({event_id, day, done: !!done, task: !!task, position: position ?? null});
const ITEM = ({id, title, notes, done, position}) => ({id, title, notes: notes ?? '', done: !!done, position: position ?? 0});

export function readLocal(user) {
  try {
    const v = JSON.parse(localStorage.getItem(localKey(user)) || 'null');
    return {marks: Array.isArray(v?.marks) ? v.marks : [], someday: Array.isArray(v?.someday) ? v.someday : []};
  } catch { return empty(); }
}
const writeLocal = (user, data) => localStorage.setItem(localKey(user), JSON.stringify({marks: data.marks.map(MARK), someday: data.someday.map(ITEM)}));
const missing = error => ['PGRST205', '42P01'].includes(error?.code) || /schema cache|does not exist/i.test(error?.message || '');

async function readAll(table, columns, order) {
  const client = await api(), rows = [];
  for (let from = 0; ; from += 1000) {
    let query = client.from(table).select(columns);
    for (const column of order) query = query.order(column);
    const {data, error} = await query.range(from, from + 999);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}
async function upsert(table, rows, user, onConflict) {
  const client = await api();
  for (let i = 0; i < rows.length; i += 500) {
    const {error} = await client.from(table).upsert(rows.slice(i, i + 500).map(r => ({...r, user_id: user.id})), {onConflict});
    if (error) throw error;
  }
}
// Rows kept in this browser go to the account; marks of events that no longer exist are dropped.
async function upload(from, user, eventIds) {
  const data = readLocal(from);
  if (!data.marks.length && !data.someday.length) return false;
  await upsert('week_marks', data.marks.map(MARK).filter(m => eventIds.has(m.event_id)), user, 'user_id,event_id,day');
  await upsert('someday', data.someday.map(ITEM), user, 'id');
  localStorage.removeItem(localKey(from));
  return true;
}

// → {marks, someday, cloud}
export async function loadWeek(user, eventIds) {
  if (!user || !cloudEnabled || !config.supabaseUrl) return {...readLocal(user), cloud: false};
  const read = async () => {
    const [marks, someday] = await Promise.all([
      readAll('week_marks', 'event_id,day,done,task,position', ['event_id', 'day']),
      readAll('someday', 'id,title,notes,done,position', ['id']),
    ]);
    return {marks, someday, cloud: true};
  };
  try {
    const data = await read();
    return await upload(user, user, eventIds) ? await read() : data;
  } catch (error) {
    if (missing(error)) return {...readLocal(user), cloud: false};
    throw error;
  }
}
// data is the whole state after the change; the lists say what changed.
export async function commitWeek(user, data, {marks = [], dropMarks = [], someday = [], dropSomeday = []}) {
  if (!data.cloud) { writeLocal(user, data); return; }
  const client = await api(), check = ({error}) => { if (error) throw error; };
  if (marks.length) await upsert('week_marks', marks.map(MARK), user, 'user_id,event_id,day');
  for (const m of dropMarks) check(await client.from('week_marks').delete().eq('user_id', user.id).eq('event_id', m.event_id).eq('day', m.day));
  if (someday.length) await upsert('someday', someday.map(ITEM), user, 'id');
  if (dropSomeday.length) check(await client.from('someday').delete().eq('user_id', user.id).in('id', dropSomeday));
}
// "Move events from this device to the account" also takes the guest's marks and Someday list.
export async function importLocalWeek(user) {
  const guest = readLocal(null);
  if (!guest.marks.length && !guest.someday.length) return 0;
  const own = readLocal(user), ids = new Set(own.someday.map(i => i.id)), seen = new Set(own.marks.map(m => m.event_id + m.day));
  writeLocal(user, {marks: own.marks.concat(guest.marks.filter(m => !seen.has(m.event_id + m.day))), someday: own.someday.concat(guest.someday.filter(i => !ids.has(i.id)))});
  localStorage.removeItem(localKey(null));
  return guest.someday.length; // loadWeek uploads them on the next load
}

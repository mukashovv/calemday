import test from 'node:test';
import assert from 'node:assert/strict';
import { handle, occurs, TOOLS } from '../supabase/functions/calemday-mcp/mcp.js';
import { occurs as appOccurs } from '../dates.js';

const RES = 'https://x.supabase.co/functions/v1/calemday-mcp';
const ID = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
function setup(seed = []) {
  const rows = seed.map(r => ({ start_time: null, end_time: null, repeat: 'none', until: null, notes: '', color: 'blue', ...r }));
  let n = 100;
  const repo = {
    all: async () => rows.map(r => ({ ...r })),
    get: async id => rows.find(r => r.id === id) || null,
    insert: async e => { if (rows.filter(r => r.date === e.date).length >= 3) throw Error('DAY_LIMIT'); const r = { id: ID(n++), ...e }; rows.push(r); return r; },
    update: async (id, f) => { const r = rows.find(x => x.id === id); Object.assign(r, f); return r; },
    remove: async id => { rows.splice(rows.findIndex(r => r.id === id), 1); },
  };
  const opts = { resource: RES, authServer: 'https://x.supabase.co/auth/v1', authenticate: async t => (t === 'good' ? { id: 'u1' } : null), repoFor: () => repo };
  const post = (body, token = 'good') => handle(new Request(RES, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) }), opts);
  const call = async (name, args) => (await (await post({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } })).json()).result;
  return { rows, opts, post, call };
}

test('asks for sign-in with protected resource metadata', async () => {
  const { post, opts } = setup();
  const r = await post({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }, 'bad');
  assert.equal(r.status, 401);
  assert.equal(r.headers.get('www-authenticate'), `Bearer resource_metadata="${RES}/.well-known/oauth-protected-resource"`);
  const meta = await (await handle(new Request(RES + '/.well-known/oauth-protected-resource'), opts)).json();
  assert.deepEqual(meta.authorization_servers, ['https://x.supabase.co/auth/v1']);
  assert.equal(meta.resource, RES);
});

test('initialize, notifications, tools/list, unknown method', async () => {
  const { post } = setup();
  const init = await (await post({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } })).json();
  assert.equal(init.result.protocolVersion, '2025-06-18');
  assert.ok(init.result.capabilities.tools);
  assert.equal((await post({ jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202);
  const list = await (await post({ jsonrpc: '2.0', id: 2, method: 'tools/list' })).json();
  assert.deepEqual(list.result.tools.map(t => t.name), ['list_events', 'create_event', 'update_event', 'delete_event']);
  const bad = await (await post({ jsonrpc: '2.0', id: 3, method: 'nope' })).json();
  assert.equal(bad.error.code, -32601);
  const batch = await (await post([{ jsonrpc: '2.0', id: 4, method: 'ping' }, { jsonrpc: '2.0', method: 'notifications/x' }])).json();
  assert.deepEqual(batch, [{ jsonrpc: '2.0', id: 4, result: {} }]);
});

test('list_events expands repeats and filters by text', async () => {
  const { call } = setup([
    { id: ID(1), title: 'Йога', date: '2026-12-01', start_time: '08:00:00', repeat: 'weekly' },
    { id: ID(2), title: 'Врач', date: '2026-12-22', notes: 'кабинет 5', start_time: '07:30:00' },
    { id: ID(3), title: 'Старое', date: '2025-01-01' },
  ]);
  const r = (await call('list_events', { from: '2026-12-21', to: '2026-12-29' })).structuredContent;
  assert.deepEqual(r.events.map(e => [e.date, e.title, e.start_time]), [['2026-12-22', 'Врач', '07:30'], ['2026-12-22', 'Йога', '08:00'], ['2026-12-29', 'Йога', '08:00']]);
  assert.equal(r.events[1].series_start, '2026-12-01');
  assert.equal(r.events[0].weekday, 'Tuesday');
  const q = (await call('list_events', { from: '2026-12-01', to: '2026-12-31', query: 'КАБИНЕТ' })).structuredContent;
  assert.deepEqual(q.events.map(e => e.id), [ID(2)]);
  assert.equal((await call('list_events', { from: '2026-01-01', to: '2027-12-31' })).isError, true);
});

test('create, update, delete with validation and the day limit', async () => {
  const { call, rows } = setup();
  const c = (await call('create_event', { title: ' Созвон ', date: '2026-12-24', start_time: '10:00', end_time: '11:00' })).structuredContent.created;
  assert.equal(c.title, 'Созвон');
  assert.ok(['amber', 'rose', 'blue', 'lilac'].includes(rows[0].color));
  for (const bad of [{ title: 'x', date: '2026-02-30' }, { title: '', date: '2026-12-24' }, { title: 'x', date: '2026-12-24', start_time: '11:00', end_time: '10:00' }, { title: 'x', date: '2026-12-24', end_time: '10:00' }, { title: 'x', date: '2026-12-24', repeat: 'hourly' }])
    assert.equal((await call('create_event', bad)).isError, true, JSON.stringify(bad));
  const u = (await call('update_event', { id: c.id, date: '2026-12-25', repeat: 'yearly', until: '2030-12-25' })).structuredContent.updated;
  assert.deepEqual([u.date, u.start_time, u.repeat, u.until], ['2026-12-25', '10:00', 'yearly', '2030-12-25']);
  assert.equal((await call('update_event', { id: c.id, start_time: null })).isError, true); // end_time without start
  assert.equal((await call('update_event', { id: c.id, start_time: null, end_time: null })).structuredContent.updated.start_time, null);
  assert.equal((await call('update_event', { id: ID(999), title: 'x' })).isError, true);
  await call('create_event', { title: 'b', date: '2026-12-25' }); await call('create_event', { title: 'c', date: '2026-12-25' });
  const limit = await call('create_event', { title: 'd', date: '2026-12-25' });
  assert.equal(limit.isError, true); assert.match(limit.content[0].text, /3 events/);
  assert.equal((await call('delete_event', { id: c.id })).structuredContent.deleted.id, c.id);
  assert.equal(rows.length, 2);
});

test('tool schemas are valid objects', () => { for (const t of TOOLS) { assert.equal(t.inputSchema.type, 'object'); assert.ok(t.description); } });

test('repeat rules match the app', () => {
  const series = ['none', 'daily', 'weekly', 'monthly', 'yearly'].flatMap(repeat => ['2024-02-29', '2026-01-31', '2026-03-15'].map(date => ({ date, repeat, until: repeat === 'daily' ? '2026-06-01' : null })));
  for (let d = new Date(2024, 0, 1, 12); d < new Date(2029, 0, 1); d.setDate(d.getDate() + 1)) {
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    for (const e of series) assert.equal(occurs(e, k), appOccurs(e, k), `${e.repeat} ${e.date} ${k}`);
  }
});

// Calemday MCP server: lets a user's own AI client (Claude, ChatGPT, Cursor…) read and change their events.
// Plain JavaScript without dependencies, so the same file runs in the Supabase Edge Function (Deno)
// and in the Node tests. index.ts only plugs in Supabase: token check and a database client
// that acts as the signed-in user, so the existing RLS and the free-plan day limit apply as in the app.
// Transport: MCP "Streamable HTTP", stateless, JSON responses (no SSE, no sessions).

export const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'];
export const MAX_RANGE_DAYS = 400;
const REPEATS = ['none', 'daily', 'weekly', 'monthly', 'yearly'];
const COLORS = ['amber', 'rose', 'blue', 'lilac'];

// Same rules as dates.js in the app (tests/mcp.test.mjs checks they agree).
const pad = n => String(n).padStart(2, '0');
const key = d => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d, 12)); };
const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && key(parse(s)) === s;
const isTime = s => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export function occurs(event, date) {
  if (date < event.date || (event.until && date > event.until)) return false;
  if (event.repeat === 'none') return date === event.date;
  const a = parse(event.date), b = parse(date);
  if (event.repeat === 'daily') return true;
  if (event.repeat === 'weekly') return a.getUTCDay() === b.getUTCDay();
  if (event.repeat === 'monthly') return a.getUTCDate() === b.getUTCDate();
  if (event.repeat === 'yearly') return a.getUTCMonth() === b.getUTCMonth() && a.getUTCDate() === b.getUTCDate();
  return false;
}
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

class ToolError extends Error {}
const fail = message => { throw new ToolError(message); };

const time = v => (v ? String(v).slice(0, 5) : null);
const row = e => ({ id: e.id, title: e.title, date: e.date, start_time: time(e.start_time), end_time: time(e.end_time), repeat: e.repeat, until: e.until ?? null, notes: e.notes ?? '' });

// Checks and normalises event fields; `base` is the stored event when updating.
function eventFields(args, base) {
  const e = { ...(base || { title: '', date: '', start_time: null, end_time: null, repeat: 'none', until: null, notes: '' }) };
  for (const k of ['title', 'date', 'start_time', 'end_time', 'repeat', 'until', 'notes']) if (args[k] !== undefined) e[k] = args[k] === '' ? (k === 'notes' || k === 'title' ? '' : null) : args[k];
  if (typeof e.title !== 'string' || !e.title.trim() || e.title.length > 200) fail('title is required, up to 200 characters.');
  e.title = e.title.trim();
  if (!isDate(e.date)) fail('date must be a real date in YYYY-MM-DD format.');
  for (const k of ['start_time', 'end_time']) if (e[k] !== null && !isTime(e[k])) fail(`${k} must be HH:MM (24-hour) or null.`);
  if (e.end_time && !e.start_time) fail('end_time needs start_time.');
  if (e.end_time && e.end_time <= e.start_time) fail('end_time must be later than start_time on the same day.');
  if (!REPEATS.includes(e.repeat)) fail(`repeat must be one of: ${REPEATS.join(', ')}.`);
  if (e.repeat === 'none') e.until = null;
  if (e.until !== null && !isDate(e.until)) fail('until must be YYYY-MM-DD or null.');
  if (e.until && e.until < e.date) fail('until cannot be earlier than date.');
  if (typeof e.notes !== 'string' || e.notes.length > 4000) fail('notes must be text up to 4000 characters.');
  return e;
}

const dateProp = d => ({ type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: d });
const timeProp = d => ({ type: ['string', 'null'], pattern: '^\\d{2}:\\d{2}$', description: d });
const fieldProps = {
  title: { type: 'string', maxLength: 200, description: 'Event title.' },
  date: dateProp('Day of the event (or first day of a repeating series), YYYY-MM-DD.'),
  start_time: timeProp('Start time HH:MM, 24-hour. Omit or null for an all-day event.'),
  end_time: timeProp('End time HH:MM on the same day, later than start_time. Optional.'),
  repeat: { type: 'string', enum: REPEATS, description: 'Repeat rule. Default none. 29 Feb repeats only in leap years; day 31 skips shorter months.' },
  until: { type: ['string', 'null'], pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'Last day of a repeating series, YYYY-MM-DD. Optional.' },
  notes: { type: 'string', maxLength: 4000, description: 'Notes: details, address, link.' },
};

export const TOOLS = [
  {
    name: 'list_events',
    title: 'List events',
    description: 'Shows the user\'s Calemday events day by day between two dates (inclusive), with repeating events expanded. Optionally filters by text in the title or notes. Use it to answer "what do I have this week" and to find an event id before changing it.',
    inputSchema: { type: 'object', properties: { from: dateProp('First day, YYYY-MM-DD.'), to: dateProp(`Last day, YYYY-MM-DD, at most ${MAX_RANGE_DAYS} days after from.`), query: { type: 'string', description: 'Optional text to search in title and notes (case-insensitive).' } }, required: ['from', 'to'], additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'create_event',
    title: 'Create event',
    description: 'Adds an event to the user\'s Calemday calendar. Dates and times are the user\'s local wall-clock time (no time zone conversion). The free plan allows at most 3 events stored on one day.',
    inputSchema: { type: 'object', properties: fieldProps, required: ['title', 'date'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
  {
    name: 'update_event',
    title: 'Update event',
    description: 'Changes an event by id. Only the fields given are changed. For a repeating event this changes the whole series (single occurrences cannot be edited separately). Get the id from list_events.',
    inputSchema: { type: 'object', properties: { id: { type: 'string', description: 'Event id from list_events.' }, ...fieldProps }, required: ['id'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'delete_event',
    title: 'Delete event',
    description: 'Deletes an event by id. For a repeating event this deletes the whole series. Confirm with the user first if there is any doubt about which event they mean.',
    inputSchema: { type: 'object', properties: { id: { type: 'string', description: 'Event id from list_events.' } }, required: ['id'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  },
];

export const INSTRUCTIONS = 'Calemday is a personal calendar. Dates are YYYY-MM-DD and times are HH:MM in the user\'s local time; there are no time zones. If you do not know today\'s date, ask the user. Changing or deleting a repeating event affects the whole series.';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const needId = id => { if (typeof id !== 'string' || !UUID.test(id)) fail('id must be an event id from list_events.'); return id; };

// repo: {all(), get(id), insert(event), update(id, fields), remove(id)} acting as the user; returns stored rows.
export async function callTool(repo, name, args = {}) {
  if (!args || typeof args !== 'object' || Array.isArray(args)) fail('arguments must be an object.');
  if (name === 'list_events') {
    const { from, to } = args, query = typeof args.query === 'string' ? args.query.trim().toLowerCase() : '';
    if (!isDate(from) || !isDate(to)) fail('from and to must be dates in YYYY-MM-DD format.');
    if (to < from) fail('to cannot be earlier than from.');
    const days = Math.round((parse(to) - parse(from)) / 864e5) + 1;
    if (days > MAX_RANGE_DAYS) fail(`The range can be at most ${MAX_RANGE_DAYS} days.`);
    const events = (await repo.all()).map(row).filter(e => !query || `${e.title}\n${e.notes}`.toLowerCase().includes(query));
    const out = [];
    for (let d = parse(from), i = 0; i < days; i++, d = new Date(d.getTime() + 864e5)) {
      const date = key(d);
      const items = events.filter(e => occurs(e, date)).sort((a, b) => (a.start_time || '').localeCompare(b.start_time || '') || a.title.localeCompare(b.title));
      for (const e of items) out.push({ date, weekday: WEEKDAYS[d.getUTCDay()], id: e.id, title: e.title, start_time: e.start_time, end_time: e.end_time, all_day: !e.start_time, notes: e.notes, ...(e.repeat !== 'none' ? { repeat: e.repeat, series_start: e.date, until: e.until } : {}) });
    }
    return { from, to, count: out.length, events: out.slice(0, 1000), ...(out.length > 1000 ? { truncated: true } : {}) };
  }
  if (name === 'create_event') {
    const e = eventFields(args);
    const color = COLORS[Math.floor(Math.random() * COLORS.length)];
    return { created: row(await repo.insert({ ...e, color })) };
  }
  if (name === 'update_event') {
    const id = needId(args.id);
    const current = await repo.get(id);
    if (!current) fail('No event with this id. Use list_events to find it.');
    const e = eventFields(args, row(current));
    const { id: _, ...fields } = e;
    return { updated: row(await repo.update(id, fields)) };
  }
  if (name === 'delete_event') {
    const id = needId(args.id);
    const current = await repo.get(id);
    if (!current) fail('No event with this id. Use list_events to find it.');
    await repo.remove(id);
    return { deleted: row(current) };
  }
  throw Object.assign(new Error(`Unknown tool: ${name}`), { rpc: -32602 });
}

// Database errors that the user or the AI can act on.
function friendly(error) {
  const m = String(error?.message || error || '');
  if (/DAY_LIMIT/.test(m)) return 'The free Calemday plan allows 3 events on one day. That day is full: pick another day, or upgrade the plan in Calemday → My account.';
  if (/schema|PGRST106|does not exist/i.test(m)) return 'Calemday cloud storage is not set up yet.';
  return null;
}

async function rpc(msg, repo) {
  const { id, method, params } = msg;
  if (method === 'initialize') {
    const asked = params?.protocolVersion;
    return { protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0], capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'calemday', title: 'Calemday', version: '1.0.0', websiteUrl: 'https://calem.supertable.day/' }, instructions: INSTRUCTIONS };
  }
  if (method === 'ping') return {};
  if (method === 'tools/list') return { tools: TOOLS };
  if (method === 'tools/call') {
    const name = params?.name;
    if (!TOOLS.some(t => t.name === name)) throw Object.assign(new Error(`Unknown tool: ${name}`), { rpc: -32602 });
    try {
      const result = await callTool(repo, name, params.arguments ?? {});
      return { content: [{ type: 'text', text: JSON.stringify(result) }], structuredContent: result };
    } catch (error) {
      const text = error instanceof ToolError ? error.message : friendly(error);
      if (!text) throw error;
      return { content: [{ type: 'text', text }], isError: true };
    }
  }
  throw Object.assign(new Error(`Method not found: ${method}`), { rpc: -32601 });
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, GET, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, content-type, accept, mcp-protocol-version, mcp-session-id, last-event-id',
  'Access-Control-Expose-Headers': 'WWW-Authenticate, Mcp-Session-Id',
};
const json = (status, body, extra = {}) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { ...CORS, ...(body === null ? {} : { 'Content-Type': 'application/json' }), ...extra } });

// options: {resource: public URL of this endpoint, authServer: Supabase Auth issuer URL,
//           authenticate(token) -> user | null, repoFor(token, user) -> repo, log?(error)}
export async function handle(req, options) {
  const url = new URL(req.url);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  // RFC 9728: where clients learn which authorization server to use.
  if (url.pathname.endsWith('/.well-known/oauth-protected-resource')) {
    return json(200, { resource: options.resource, authorization_servers: [options.authServer], bearer_methods_supported: ['header'], resource_name: 'Calemday', resource_documentation: 'https://calem.supertable.day/' });
  }
  const challenge = { 'WWW-Authenticate': `Bearer resource_metadata="${options.resource}/.well-known/oauth-protected-resource"` };
  const token = req.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  const user = token ? await options.authenticate(token).catch(() => null) : null;
  if (!user) return json(401, { error: 'invalid_token', error_description: 'Sign in to Calemday to continue.' }, challenge);
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed' }, { Allow: 'POST, OPTIONS' });
  let body;
  try { body = await req.json(); } catch { return json(400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); }
  const batch = Array.isArray(body), messages = batch ? body : [body];
  if (!messages.length) return json(400, { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } });
  const repo = options.repoFor(token, user);
  const replies = [];
  for (const msg of messages) {
    if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
      if (msg && (msg.result !== undefined || msg.error !== undefined)) continue; // a client's response: nothing to answer
      replies.push({ jsonrpc: '2.0', id: msg?.id ?? null, error: { code: -32600, message: 'Invalid Request' } });
      continue;
    }
    if (msg.id === undefined || msg.id === null) continue; // notification
    try {
      replies.push({ jsonrpc: '2.0', id: msg.id, result: await rpc(msg, repo) });
    } catch (error) {
      if (!error.rpc) options.log?.(error);
      replies.push({ jsonrpc: '2.0', id: msg.id, error: { code: error.rpc || -32603, message: error.rpc ? error.message : 'Internal error' } });
    }
  }
  if (!replies.length) return json(202, null);
  return json(200, batch ? replies : replies[0]);
}

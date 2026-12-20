import { createClient } from "npm:@supabase/supabase-js@2";
import { handle } from "./mcp.js";

// Remote MCP server for Calemday: https://<project>.supabase.co/functions/v1/calemday-mcp
// Sign-in uses Supabase Auth's OAuth 2.1 server (same accounts as SuperTable). The user's access token is
// passed on to the database, so RLS limits every query to that user's own events; no service key is used.
// Deploy with --no-verify-jwt: this function checks the token itself and must answer 401 with the
// WWW-Authenticate header that tells AI clients where to sign in.
const url = Deno.env.get("SUPABASE_URL")!;
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const resource = url + "/functions/v1/calemday-mcp";
const auth = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });

function repoFor(token: string, user: { id: string }) {
  const db = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
    db: { schema: "calemday" },
  });
  const columns = "id,title,date,start_time,end_time,repeat,until,color,notes";
  const check = <T>({ data, error }: { data: T; error: unknown }) => { if (error) throw error; return data; };
  return {
    async all() {
      const rows: unknown[] = [];
      for (let from = 0; ; from += 1000) {
        const page = check(await db.from("events").select(columns).order("id").range(from, from + 999)) as unknown[];
        rows.push(...page);
        if (page.length < 1000) return rows;
      }
    },
    async get(id: string) { return check(await db.from("events").select(columns).eq("id", id).maybeSingle()); },
    async insert(event: Record<string, unknown>) { return check(await db.from("events").insert({ ...event, user_id: user.id }).select(columns).single()); },
    async update(id: string, fields: Record<string, unknown>) { return check(await db.from("events").update(fields).eq("id", id).select(columns).single()); },
    async remove(id: string) { check(await db.from("events").delete().eq("id", id)); },
  };
}

Deno.serve(req => handle(req, {
  resource,
  authServer: url + "/auth/v1",
  async authenticate(token: string) {
    const { data, error } = await auth.auth.getUser(token);
    return error ? null : data.user;
  },
  repoFor,
  log: (error: unknown) => console.error(error),
}));

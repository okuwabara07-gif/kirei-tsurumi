// キレイ鶴見店：確定シフト。店側が作って確定すると、使っているスタッフ全員が同じ表を見られる。
// 休みの希望や理由は、ほかのスタッフには返さない（出勤日と区分だけ）。
import postgres from "npm:postgres@3.4.5";
const env = (k: string, d = "") => Deno.env.get(k) ?? d;
const SITE = env("STAFF_SITE", "https://kirei-tsurumi.com");
const sql = postgres(env("SUPABASE_DB_URL"), { prepare: false, max: 3, idle_timeout: 20 });
class Err extends Error { constructor(public status: number, msg: string) { super(msg); } }
const bad = (m: string): never => { throw new Err(400, m); };
const sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((x) => x.toString(16).padStart(2, "0")).join("");
// deno-lint-ignore no-explicit-any
type Row = any;
const month1 = (v: unknown) => typeof v === "string" && /^20\d{2}-(0[1-9]|1[0-2])$/.test(v) ? `${v}-01` : bad("月の指定が正しくありません");
const names = async (cells: Row[]) => {
  const ids = [...new Set(cells.flatMap((c) => Object.keys(c ?? {})))];
  return ids.length ? await sql`select id, name from kirei_staff.members where id in ${sql(ids)} order by created_at, name` : [];
};

const acts: Record<string, (m: Row, b: Row) => Promise<unknown>> = {
  async s_home() {
    const rosters = await sql`select to_char(month,'YYYY-MM') as month, live, published_at from kirei_staff.rosters
      where live is not null and month >= date_trunc('month', now() at time zone 'Asia/Tokyo') - interval '1 month' order by month`;
    return { rosters: rosters.map((r: Row) => ({ month: r.month, cells: r.live.cells, closed: r.live.closed, published_at: r.published_at })), names: await names(rosters.map((r: Row) => r.live.cells)) };
  },
  async a_s_home() {
    const rosters = await sql`select to_char(month,'YYYY-MM') as month, cells, closed, live is not null as live, published_at,
      (live is null or live <> jsonb_build_object('cells', cells, 'closed', closed)) as dirty from kirei_staff.rosters order by month desc limit 12`;
    return { rosters, names: await names(rosters.map((r: Row) => r.cells)) };
  },
  async a_s_save(m, b) {
    const month = month1(b.month), n = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate();
    const day = (d: string) => /^([1-9]|[12]\d|3[01])$/.test(d) && +d <= n;
    if (!b.cells || typeof b.cells !== "object" || !Array.isArray(b.closed) || !b.closed.every((d: unknown) => Number.isInteger(d) && day(String(d)))) bad("シフトの内容が正しくありません");
    const closed = [...new Set<number>(b.closed)].sort((x, y) => x - y), cells: Row = {};
    const known = new Set((await sql`select id from kirei_staff.members where role = 'staff'`).map((x: Row) => x.id));
    for (const [id, days] of Object.entries(b.cells as Row)) {
      if (!known.has(id) || !days || typeof days !== "object") bad("シフトの内容が正しくありません");
      const o: Row = {};
      for (const [d, c] of Object.entries(days as Row)) { if (!day(d) || !/^[A-F]$/.test(String(c))) bad("シフトの内容が正しくありません"); if (!closed.includes(+d)) o[d] = c; }
      if (Object.keys(o).length) cells[id] = o;
    }
    const live = b.publish === true;
    if (live && !Object.keys(cells).length) bad("出勤がひとつも入っていません");
    await sql`insert into kirei_staff.rosters (month, cells, closed) values (${month}, ${sql.json(cells)}, ${sql.json(closed)})
      on conflict (month) do update set cells = excluded.cells, closed = excluded.closed, updated_at = now()`;
    if (live) await sql`update kirei_staff.rosters set live = jsonb_build_object('cells', cells, 'closed', closed), published_at = now() where month = ${month}`;
    await sql`insert into kirei_staff.audit_log (member_id, action, detail) values (${m.id}, ${live ? "roster_publish" : "roster_save"}, ${sql.json({ month })})`;
    return {};
  },
  async a_s_hide(m, b) {
    const month = month1(b.month);
    await sql`update kirei_staff.rosters set live = null, published_at = null where month = ${month}`;
    await sql`insert into kirei_staff.audit_log (member_id, action, detail) values (${m.id}, 'roster_hide', ${sql.json({ month })})`;
    return {};
  },
};

Deno.serve(async (req) => {
  const origin = req.headers.get("origin") ?? "";
  const cors: Record<string, string> = { "Access-Control-Allow-Origin": [SITE, "https://www.kirei-tsurumi.com"].includes(origin) ? origin : SITE, Vary: "Origin", "Access-Control-Allow-Headers": "content-type, x-staff-session", "Cache-Control": "no-store" };
  const out = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    if (req.method !== "POST") throw new Err(405, "POST only");
    const b = await req.json().catch(() => bad("送信内容を読み取れませんでした"));
    const [m] = await sql`select m.* from kirei_staff.sessions s join kirei_staff.members m on m.id = s.member_id
      where s.token_hash = ${await sha(req.headers.get("x-staff-session") ?? "")} and s.expires_at > now() and m.status = 'active'`;
    if (!m) throw new Err(401, "開き直してください");
    if (!Object.hasOwn(acts, b?.action)) throw new Err(404, "not found");
    if (b.action.startsWith("a_") && m.role !== "admin") throw new Err(403, "この操作はできません");
    return out(await acts[b.action](m, b));
  } catch (e) {
    if (e instanceof Err) return out({ error: e.message }, e.status);
    console.error(e);
    return out({ error: "うまくいきませんでした。時間をおいてもう一度お試しください" }, 500);
  }
});

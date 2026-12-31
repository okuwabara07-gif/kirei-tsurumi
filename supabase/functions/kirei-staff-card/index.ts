// キレイ鶴見店：月末のタイムカード（表・裏）と、届いたものを店の Mac mini へ保存する受け口。
//   画面から … x-staff-session（a_ で始まる操作は role=admin だけ）
//   Macから … x-device-token（端末ごとの合言葉。DBにはハッシュだけ）
import postgres from "npm:postgres@3.4.5";

const env = (k: string, d = "") => Deno.env.get(k) ?? d;
const LINE = env("LINE_API_BASE", "https://api.line.me");
const SITE = env("STAFF_SITE", "https://kirei-tsurumi.com");
const BUCKET = "kirei-staff-docs";
const sql = postgres(env("SUPABASE_DB_URL"), { prepare: false, max: 3, idle_timeout: 20 });
class Err extends Error { constructor(public status: number, msg: string) { super(msg); } }
const bad = (m: string): never => { throw new Err(400, m); };
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha = async (s: string | Uint8Array<ArrayBuffer>) => hex(await crypto.subtle.digest("SHA-256", typeof s === "string" ? new TextEncoder().encode(s) : s));
const isUuid = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f-]{36}$/.test(s);
const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const prev = (ym: string) => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 2, 1)).toISOString().slice(0, 7);
// deno-lint-ignore no-explicit-any
type Row = any;
const log = (m: string | null, action: string, detail: Row = {}) => sql`insert into kirei_staff.audit_log (member_id, action, detail) values (${m}, ${action}, ${sql.json(detail)})`;
const month1 = (v: unknown) => {
  const t = today().slice(0, 7);
  if (v !== t && v !== prev(t)) bad("送れるのは今月分と先月分です");
  return `${v}-01`;
};

const key = () => env("SUPABASE_SERVICE_ROLE_KEY");
const store = async (path: string, init: RequestInit = {}) => {
  const r = await fetch(`${env("SUPABASE_URL")}/storage/v1${path}`, { ...init, headers: { Authorization: `Bearer ${key()}`, apikey: key(), ...(init.body ? { "Content-Type": "application/json" } : {}) } });
  if (!r.ok) { await r.body?.cancel(); console.error("storage", path.split("/").slice(0, 4).join("/"), r.status); throw new Err(502, "ファイルの処理に失敗しました。もう一度お試しください"); }
  return r;
};
const pub = (u: string) => `${env("PUBLIC_SUPABASE_URL", env("SUPABASE_URL"))}/storage/v1${u}`;
const exists = async (p: string) => { try { await (await store(`/object/info/${BUCKET}/${p}`)).body?.cancel(); return true; } catch { return false; } };
const view = async (p: string) => pub((await (await store(`/object/sign/${BUCKET}/${p}`, { method: "POST", body: JSON.stringify({ expiresIn: 300 }) })).json()).signedURL);

async function push(ids: string[], alt: string, lead: string, label: string, page: string): Promise<{ sent: number; reason?: string }> {
  ids = ids.filter(Boolean); // LINEとつながっていない人は飛ばす
  if (!ids.length) return { sent: 0 };
  try {
    const [s] = await sql`select * from kirei_staff.settings`;
    if (!s.messaging_channel_id || !s.messaging_channel_secret) return { sent: 0, reason: "LINE公式アカウントがまだつながっていません" };
    const call = async (path: string, token?: string, body?: Row) => {
      const r = await fetch(LINE + path, { method: body ? "POST" : "GET", headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body && token ? { "Content-Type": "application/json" } : {}) }, body: body ? (token ? JSON.stringify(body) : new URLSearchParams(body)) : undefined });
      if (!r.ok) throw new Error(`${path} ${r.status}`);
      return r.json();
    };
    const token = (await call("/oauth2/v3/token", undefined, { grant_type: "client_credentials", client_id: s.messaging_channel_id, client_secret: s.messaging_channel_secret })).access_token;
    const q = await call("/v2/bot/message/quota", token);
    if (q.type === "limited") {
      const left = Math.max(0, q.value - (await call("/v2/bot/message/quota/consumption", token)).totalUsage);
      if (left < ids.length) return { sent: 0, reason: `今月の残りが${left}通で足りません` };
    }
    await call("/v2/bot/message/multicast", token, { to: ids, messages: [{ type: "flex", altText: alt, contents: { type: "bubble",
      body: { type: "box", layout: "vertical", contents: [{ type: "text", text: lead, wrap: true, size: "md" }] },
      footer: { type: "box", layout: "vertical", contents: [{ type: "button", style: "primary", color: "#111111", action: { type: "uri", label, uri: `https://liff.line.me/${s.liff_id}?p=${page}` } }] } } }] });
    return { sent: ids.length };
  } catch (e) { console.error("push", (e as Error).message); return { sent: 0, reason: "LINEに送れませんでした" }; }
}

const acts: Record<string, (m: Row, b: Row) => Promise<unknown>> = {
  async c_home(m) {
    const cards = await sql`select distinct on (month) to_char(month,'YYYY-MM') as month, sent_at from kirei_staff.timecards where member_id = ${m.id} and status = 'sent' order by month desc, sent_at desc limit 12`;
    return { cards, since: new Date(new Date(m.approved_at ?? m.created_at).getTime() + 9 * 3600e3).toISOString().slice(0, 7) };
  },
  async c_start(m, b) {
    const month = month1(b.month), ups = await Promise.all(["front", "back"].map(async (s) => {
      const path = `cards/${month.slice(0, 7)}/${m.id}/${s}-${crypto.randomUUID()}.jpg`;
      return { path, url: pub((await (await store(`/object/upload/sign/${BUCKET}/${path}`, { method: "POST", body: "{}" })).json()).url) };
    }));
    const [r] = await sql`insert into kirei_staff.timecards (member_id, month, front_path, back_path) values (${m.id}, ${month}, ${ups[0].path}, ${ups[1].path}) returning id`;
    return { id: r.id, urls: ups.map((u) => u.url) };
  },
  async c_done(m, b) {
    const [r] = isUuid(b.id) ? await sql`select *, to_char(month,'YYYY-MM') as ym from kirei_staff.timecards where id = ${b.id} and member_id = ${m.id} and status = 'uploading'` : [];
    if (!r) throw new Err(404, "タイムカードが見つかりません");
    if (!(await exists(r.front_path)) || !(await exists(r.back_path))) bad("届いていない写真があります。もう一度送ってください");
    await sql`update kirei_staff.timecards set status = 'sent', sent_at = now() where id = ${r.id}`;
    await log(m.id, "timecard", { id: r.id, month: r.ym });
    const to = await sql`select line_user_id from kirei_staff.members where role = 'admin' and status = 'active' and id <> ${m.id}`;
    await push(to.map((x: Row) => x.line_user_id), "タイムカードが届きました", `${m.name}さんの${+r.ym.slice(5)}月分のタイムカード（表・裏）が届きました。`, "タイムカードを見る", "card");
    return {};
  },
  async a_c_home() {
    const [cards, [d], [q]] = await Promise.all([
      sql`select distinct on (month, member_id) id, member_id, to_char(month,'YYYY-MM') as month, sent_at, seen_at from kirei_staff.timecards
        where status = 'sent' and month >= now() - interval '13 months' order by month desc, member_id, sent_at desc`,
      sql`select paired_at, last_seen_at, last_note from kirei_staff.saver_devices where token_hash is not null and not revoked order by paired_at desc limit 1`,
      sql`select count(*)::int as wait from kirei_staff.archive_all a where not exists (select 1 from kirei_staff.archive_items i where i.key = a.key and i.saved_at is not null)`,
    ]);
    return { cards, saver: { paired: !!d, last_seen_at: d?.last_seen_at ?? null, note: d?.last_note ?? null, wait: q.wait } };
  },
  async a_c_view(m, b) {
    const [r] = isUuid(b.id) ? await sql`update kirei_staff.timecards set seen_at = coalesce(seen_at, now()) where id = ${b.id} and status = 'sent' returning front_path, back_path` : [];
    if (!r) throw new Err(404, "タイムカードが見つかりません");
    await log(m.id, "timecard_view", { id: b.id });
    return { urls: [await view(r.front_path), await view(r.back_path)] };
  },
  async a_c_remind(m, b) {
    const month = month1(b.month);
    const t = await sql`select line_user_id from kirei_staff.members m where status = 'active' and role = 'staff' and kind = 'current'
      and not exists (select 1 from kirei_staff.timecards c where c.member_id = m.id and c.month = ${month} and c.status = 'sent')`;
    await log(m.id, "timecard_remind", { month, n: t.length });
    return push(t.map((x: Row) => x.line_user_id), "タイムカードをお願いします", `${+month.slice(5, 7)}月分のタイムカードを、最後の出勤日に写真で送ってください（表と裏）。`, "タイムカードを送る", "card");
  },
};

// ── Mac mini ────────────────────────────────────────
const plain = (t: string, status = 200) => new Response(t, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
async function device(token: string, b: Row): Promise<Response> {
  if (!/^[0-9a-f]{64}$/.test(token)) return plain("unauthorized", 401);
  const th = await sha(token);
  if (b.action === "pair") {
    const r = await sql`update kirei_staff.saver_devices set token_hash = ${th}, pair_hash = null, paired_at = now()
      where pair_hash = ${await sha(String(b.code ?? ""))} and token_hash is null and not revoked and pair_expires_at > now() returning id`;
    return r.length === 1 ? plain("ok") : plain("pairing failed", 401);
  }
  const [d] = await sql`update kirei_staff.saver_devices set last_seen_at = now() where token_hash = ${th} and not revoked returning id`;
  if (!d) return plain("unauthorized", 401);
  if (b.action === "list") {
    const r = await sql`select a.key, a.rel from kirei_staff.archive_all a where not exists (select 1 from kirei_staff.archive_items i where i.key = a.key and i.saved_at is not null) order by a.at limit 200`;
    return plain(r.map((x: Row) => `${x.key}\t${x.rel}\n`).join(""));
  }
  if (b.action === "get") {
    const [x] = await sql`select key, rel, file_path, body from kirei_staff.archive_all where key = ${String(b.key ?? "")}`;
    if (!x) return plain("not found", 404);
    const data = x.file_path ? new Uint8Array(await (await store(`/object/${BUCKET}/${x.file_path}`)).arrayBuffer()) : new TextEncoder().encode(x.body);
    await sql`insert into kirei_staff.archive_items (key, rel, sha256) values (${x.key}, ${x.rel}, ${await sha(data)}) on conflict (key) do update set sha256 = excluded.sha256, rel = excluded.rel`;
    return new Response(data, { headers: { "Content-Type": "application/octet-stream", "Cache-Control": "no-store" } });
  }
  if (b.action === "saved") {
    const r = await sql`update kirei_staff.archive_items set saved_at = now() where key = ${String(b.key ?? "")} and sha256 = ${String(b.sha256 ?? "")} returning key`;
    return r.length ? plain("ok") : plain("mismatch", 409);
  }
  if (b.action === "note") {
    await sql`update kirei_staff.saver_devices set last_note = ${b.note === "no_disk" ? "no_disk" : b.note === "error" ? "error" : null} where id = ${d.id}`;
    return plain("ok");
  }
  return plain("not found", 404);
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin") ?? "";
  const cors: Record<string, string> = { "Access-Control-Allow-Origin": [SITE, "https://www.kirei-tsurumi.com"].includes(origin) ? origin : SITE, Vary: "Origin", "Access-Control-Allow-Headers": "content-type, x-staff-session", "Cache-Control": "no-store" };
  const out = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    if (req.method !== "POST") throw new Err(405, "POST only");
    const b = await req.json().catch(() => bad("送信内容を読み取れませんでした"));
    const dt = req.headers.get("x-device-token");
    if (dt !== null) return await device(dt, b ?? {});
    const [m] = await sql`select m.* from kirei_staff.sessions s join kirei_staff.members m on m.id = s.member_id
      where s.token_hash = ${await sha(req.headers.get("x-staff-session") ?? "")} and s.expires_at > now() and m.status = 'active'`;
    if (!m) throw new Err(401, "ログインし直してください");
    const f = Object.hasOwn(acts, b.action) ? acts[b.action] : null;
    if (!f) throw new Err(404, "not found");
    if (b.action.startsWith("a_") && m.role !== "admin") throw new Err(403, "この操作はできません");
    return out(await f(m, b));
  } catch (e) {
    if (e instanceof Err) return out({ error: e.message }, e.status);
    console.error(e);
    return out({ error: "うまくいきませんでした。時間をおいてもう一度お試しください" }, 500);
  }
});

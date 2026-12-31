// キレイ鶴見店 スタッフページの鍵：名前＋パスワード、自動ログイン、店側の承認。
import postgres from "npm:postgres@3.4.5";
const env = (k: string, d = "") => Deno.env.get(k) ?? d;
const LINE = env("LINE_API_BASE", "https://api.line.me");
const SITE = env("STAFF_SITE", "https://kirei-tsurumi.com");
const sql = postgres(env("SUPABASE_DB_URL"), { prepare: false, max: 3, idle_timeout: 20 });
class Err extends Error { constructor(public status: number, msg: string) { super(msg); } }
const bad = (m: string, s = 400): never => { throw new Err(s, m); };
const hex = (b: ArrayBuffer | Uint8Array<ArrayBuffer>) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const enc = new TextEncoder();
const sha = async (s: string) => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
const rnd = (n = 32) => hex(crypto.getRandomValues(new Uint8Array(n)));
const isUuid = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f-]{36}$/.test(s);
// deno-lint-ignore no-explicit-any
type Row = any;
const log = (m: string | null, action: string, detail: Row = {}) => sql`insert into kirei_staff.audit_log (member_id, action, detail) values (${m}, ${action}, ${sql.json(detail)})`;

const ITER = 150000;
async function derive(pw: string, salt: string, iter: number) {
  const k = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: iter }, k, 256));
}
const hashPw = async (pw: string) => { const s = rnd(16); return `${ITER}$${s}$${await derive(pw, s, ITER)}`; };
async function checkPw(pw: string, h: string) {
  const [i, s, d] = h.split("$"), x = await derive(pw, s, +i); let n = 0;
  for (let j = 0; j < d.length; j++) n |= d.charCodeAt(j) ^ x.charCodeAt(j);
  return n === 0;
}
const norm = (v: unknown) => typeof v === "string" ? v.normalize("NFKC") : "";
function newPw(v: unknown, min: number) {
  const p = norm(v);
  if ([...p].length < min) bad(`パスワードは${min}文字以上にしてください`);
  if (p.length > 100) bad("パスワードが長すぎます");
  if (/^(.)\1*$/u.test(p) || /^(123|1234|12345|123456|abc|abcd)$/i.test(p)) bad("同じ文字だけ・123・abc は、すぐ当てられるので使えません");
  return p;
}
const settings = async (): Promise<Row> => (await sql`select * from kirei_staff.settings`)[0];
async function gate(k: unknown) {
  const s = await settings();
  if (typeof k !== "string" || k.length < 20 || !s.entry_key || await sha(k) !== await sha(s.entry_key)) throw new Err(403, "店から届いたリンクから開いてください");
}
async function open(id: string, keep: boolean) {
  const token = rnd(), device = keep ? rnd() : null;
  await sql`delete from kirei_staff.sessions where expires_at < now()`;
  await sql`insert into kirei_staff.sessions values (${await sha(token)}, ${id}, now() + interval '12 hours')`;
  if (device) {
    await sql`delete from kirei_staff.devices where expires_at < now()`;
    await sql`insert into kirei_staff.devices (token_hash, member_id, expires_at) values (${await sha(device)}, ${id}, now() + interval '180 days')`;
  }
  return { state: "open", token, device };
}

const acts: Record<string, (b: Row) => Promise<unknown>> = {
  async names(b) {
    await gate(b.k);
    return { names: await sql`select id, name, pw_hash is not null as set from kirei_staff.members where status = 'active' and role = 'staff' order by created_at, name` };
  },
  async login(b) {
    await gate(b.k);
    const [m] = b.admin ? await sql`select * from kirei_staff.members where role = 'admin' and status = 'active' and pw_hash is not null order by created_at limit 1`
      : isUuid(b.id) ? await sql`select * from kirei_staff.members where id = ${b.id} and role = 'staff' and status = 'active' and pw_hash is not null` : [];
    if (!m) bad("開けませんでした。店に連絡してください");
    // 3文字でも総当たりできないように、間違いの回数で止める（先に数えて、同時に試しても抜けられないようにする）
    if (m.role === "staff" && m.pw_fails >= 15) bad("間違いが続いたため止めています。「パスワードを忘れた」から店の承認を受けてください", 423);
    const [c] = await sql`update kirei_staff.members set pw_fails = pw_fails + 1, pw_lock_until = case when (pw_fails + 1) % 5 = 0 then now() + interval '15 minutes' else pw_lock_until end
      where id = ${m.id} and (pw_lock_until is null or pw_lock_until < now()) and (role = 'admin' or pw_fails < 15) returning pw_fails`;
    if (!c) bad("間違いが続いたため、15分ほど止めています。時間をおくか、「パスワードを忘れた」を押してください", 423);
    if (!(await checkPw(norm(b.pw), m.pw_hash))) { await log(m.id, "pw_wrong", { n: c.pw_fails }); bad("パスワードが違います", 401); }
    await sql`update kirei_staff.members set pw_fails = 0, pw_lock_until = null where id = ${m.id}`;
    await log(m.id, "pw_login");
    return open(m.id, b.keep !== false);
  },
  async auto(b) {
    const [d] = typeof b.device === "string" && /^[0-9a-f]{64}$/.test(b.device) ? await sql`update kirei_staff.devices d set last_at = now(), expires_at = now() + interval '180 days' from kirei_staff.members m
      where d.token_hash = ${await sha(b.device)} and d.expires_at > now() and m.id = d.member_id and m.status = 'active' returning m.id` : [];
    return d ? open(d.id, false) : { state: "locked" };
  },
  async logout(b) {
    if (typeof b.device === "string") await sql`delete from kirei_staff.devices where token_hash = ${await sha(b.device)}`;
    if (typeof b.token === "string") await sql`delete from kirei_staff.sessions where token_hash = ${await sha(b.token)}`;
    return {};
  },
  // はじめて・忘れた・新しい人の申請。承認されるまで何も変わらない
  async request(b) {
    await gate(b.k);
    const pw = newPw(b.pw, 3);
    const [{ n }] = await sql`select count(*)::int as n from kirei_staff.pw_requests where status = 'pending' and created_at > now() - interval '7 days'`;
    if (n >= 40) bad("申請が混み合っています。店に連絡してください", 429);
    let type = "join", name = "", id: string | null = null, kind: string | null = null;
    if (b.id) {
      const [m] = isUuid(b.id) ? await sql`select id, name, pw_hash is not null as set from kirei_staff.members where id = ${b.id} and role = 'staff' and status = 'active'` : [];
      if (!m) bad("名前が見つかりません");
      type = m.set ? "forgot" : "first"; name = m.name; id = m.id;
    } else {
      name = typeof b.name === "string" ? b.name.trim() : "";
      if (!name || name.length > 40) bad("お名前を40文字以内で入力してください");
      kind = b.kind === "new" ? "new" : "current";
    }
    const claim = rnd(), code = String(1000 + crypto.getRandomValues(new Uint32Array(1))[0] % 9000);
    await sql`insert into kirei_staff.pw_requests (type, member_id, name, kind, pw_hash, claim_hash, code, keep) values (${type}, ${id}, ${name}, ${kind}, ${await hashPw(pw)}, ${await sha(claim)}, ${code}, ${b.keep !== false})`;
    return { claim, code, name };
  },
  async claim(b) {
    const [r] = typeof b.claim === "string" ? await sql`select r.*, m.status as mst from kirei_staff.pw_requests r left join kirei_staff.members m on m.id = r.member_id where r.claim_hash = ${await sha(b.claim)} and r.created_at > now() - interval '7 days'` : [];
    if (!r || r.status === "used") return { state: "gone" };
    if (r.status === "denied") return { state: "denied" };
    if (r.status === "pending" || r.mst !== "active") return { state: "pending", code: r.code, name: r.name };
    const [u] = await sql`update kirei_staff.pw_requests set status = 'used' where id = ${r.id} and status = 'approved' returning member_id`;
    return u ? open(u.member_id, r.keep) : { state: "gone" };
  },
  // 店側の最初の設定（1回だけ使えるリンク）
  async setup(b) {
    await gate(b.k);
    const pw = newPw(b.pw, 8);
    const [s] = await sql`update kirei_staff.settings set setup_hash = null, setup_expires_at = null where setup_hash = ${await sha(String(b.code ?? ""))} and setup_expires_at > now() returning id`;
    if (!s) bad("このリンクは使えません。期限が切れたか、使用済みです", 403);
    const h = await hashPw(pw);
    let [m] = await sql`update kirei_staff.members set pw_hash = ${h}, pw_fails = 0, pw_lock_until = null where id = (select id from kirei_staff.members where role = 'admin' and status = 'active' order by created_at limit 1) returning id`;
    if (!m) [m] = await sql`insert into kirei_staff.members (name, role, status, approved_at, pw_hash) values ('店長', 'admin', 'active', now(), ${h}) returning id`;
    await sql`delete from kirei_staff.devices where member_id = ${m.id}`;
    await sql`delete from kirei_staff.sessions where member_id = ${m.id}`;
    await log(m.id, "admin_setup");
    return open(m.id, b.keep !== false);
  },
};
const own: Record<string, (m: Row, b: Row) => Promise<unknown>> = {
  // LINEの中で開いたとき、通知の送り先として本人のLINEを結びつける
  async line_link(m, b) {
    const s = await settings();
    if (!s.login_channel_id) return {};
    const r = await fetch(`${LINE}/oauth2/v2.1/verify`, { method: "POST", body: new URLSearchParams({ id_token: String(b.id_token ?? ""), client_id: s.login_channel_id }) });
    if (!r.ok) return {};
    const sub = (await r.json()).sub as string;
    const [x] = await sql`update kirei_staff.members set line_user_id = ${sub} where id = ${m.id} and line_user_id is null and not exists (select 1 from kirei_staff.members where line_user_id = ${sub}) returning id`;
    if (x) await log(m.id, "line_link");
    return { linked: !!x };
  },
  async a_req(_m) {
    const [requests, s, setm] = await Promise.all([
      sql`select id, type, name, kind, code, created_at from kirei_staff.pw_requests where status = 'pending' and created_at > now() - interval '7 days' order by created_at`,
      settings(), sql`select id from kirei_staff.members where pw_hash is not null`]);
    return { requests, link: `${SITE}/staff#k=${s.entry_key}`, set: setm.map((x: Row) => x.id) };
  },
  // 承認。新しい人は「承認待ち」の名簿に入れ、続けて a_member で使えるようにする
  async a_req_decide(m, b) {
    if (!isUuid(b.id)) bad("申請が見つかりません");
    return await sql.begin(async (tx: Row) => {
      const [r] = await tx`select * from kirei_staff.pw_requests where id = ${b.id} and status = 'pending' for update`;
      if (!r) throw new Err(404, "この申請は処理済みです");
      if (!b.ok) { await tx`update kirei_staff.pw_requests set status = 'denied', decided_at = now() where id = ${r.id}`; return {}; }
      let id = r.member_id;
      if (r.type === "join") [{ id }] = await tx`insert into kirei_staff.members (name, kind, pw_hash) values (${r.name}, ${b.kind === "new" ? "new" : "current"}, ${r.pw_hash}) returning id`;
      else {
        await tx`update kirei_staff.members set pw_hash = ${r.pw_hash}, pw_fails = 0, pw_lock_until = null where id = ${id}`;
        await tx`delete from kirei_staff.devices where member_id = ${id}`; // 前の端末は締め出す
        await tx`delete from kirei_staff.sessions where member_id = ${id}`;
        await tx`update kirei_staff.pw_requests set status = 'denied', decided_at = now() where member_id = ${id} and status in ('pending', 'approved') and id <> ${r.id}`;
      }
      await tx`update kirei_staff.pw_requests set status = 'approved', decided_at = now(), member_id = ${id} where id = ${r.id}`;
      await tx`insert into kirei_staff.audit_log (member_id, action, detail) values (${m.id}, 'pw_approve', ${tx.json({ to: id, type: r.type })})`;
      return { member_id: id };
    });
  },
  async a_add(m, b) {
    const name = typeof b.name === "string" ? b.name.trim() : "";
    if (!name || name.length > 40) bad("お名前を40文字以内で入力してください");
    if ((await sql`select 1 from kirei_staff.members where name = ${name} and status <> 'stopped'`).length) bad("同じ名前の人がいます");
    const [x] = await sql`insert into kirei_staff.members (name, kind) values (${name}, ${b.kind === "new" ? "new" : "current"}) returning id`;
    await log(m.id, "member_add", { id: x.id });
    return { member_id: x.id };
  },
  async a_entry_renew(m) {
    await sql`update kirei_staff.settings set entry_key = ${rnd(16)}`;
    await log(m.id, "entry_renew");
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
    const a = String(b?.action ?? "").replace(/^k_/, "").replace(/^a_k_/, "a_");
    if (Object.hasOwn(acts, a)) return out(await acts[a](b));
    if (!Object.hasOwn(own, a)) throw new Err(404, "not found");
    const [m] = await sql`select m.* from kirei_staff.sessions s join kirei_staff.members m on m.id = s.member_id
      where s.token_hash = ${await sha(req.headers.get("x-staff-session") ?? "")} and s.expires_at > now() and m.status = 'active'`;
    if (!m) throw new Err(401, "開き直してください");
    if (a.startsWith("a_") && m.role !== "admin") throw new Err(403, "この操作はできません");
    return out(await own[a](m, b));
  } catch (e) {
    if (e instanceof Err) return out({ error: e.message }, e.status);
    console.error(e);
    return out({ error: "うまくいきませんでした。時間をおいてもう一度お試しください" }, 500);
  }
});

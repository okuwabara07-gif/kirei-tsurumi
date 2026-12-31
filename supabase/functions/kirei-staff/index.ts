// キレイ鶴見店 スタッフ専用LINEの受付。
//   POST /kirei-staff/webhook … LINEからの通知（署名を検証）
//   POST /kirei-staff/api     … スタッフページから（ログイン必須。管理操作は role=admin だけ）
import postgres from "npm:postgres@3.4.5";

const env = (k: string, d = "") => Deno.env.get(k) ?? d;
const LINE = env("LINE_API_BASE", "https://api.line.me");
const LINE_DATA = env("LINE_DATA_BASE", "https://api-data.line.me");
const SITE = env("STAFF_SITE", "https://kirei-tsurumi.com");
const BUCKET = "kirei-staff-docs";
const ORIGINS = [SITE, "https://www.kirei-tsurumi.com"];
const sql = postgres(env("SUPABASE_DB_URL"), { prepare: false, max: 3, idle_timeout: 20 });

class Err extends Error { constructor(public status: number, msg: string) { super(msg); } }
const bad = (m: string): never => { throw new Err(400, m); };
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha = async (s: string) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
const isUuid = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f-]{36}$/.test(s);
const isDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
const text = (v: unknown, max: number, name: string, need = true) => {
  const s = typeof v === "string" ? v.trim() : "";
  if (need && !s) bad(`${name}を入力してください`);
  if (s.length > max) bad(`${name}は${max}文字以内にしてください`);
  return s;
};
const month1 = (v: unknown) => {
  if (typeof v !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(v)) bad("月の指定が正しくありません");
  return `${v}-01`;
};
const todayJst = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

// deno-lint-ignore no-explicit-any
type Row = any;
const settings = async (): Promise<Row> => (await sql`select * from kirei_staff.settings`)[0];
const log = (m: string | null, action: string, detail: Row = {}) =>
  sql`insert into kirei_staff.audit_log (member_id, action, detail) values (${m}, ${action}, ${sql.json(detail)})`;

// ── LINE ────────────────────────────────────────────
async function botToken(s: Row) {
  if (!s.messaging_channel_id || !s.messaging_channel_secret) throw new Err(409, "LINE公式アカウントがまだつながっていません");
  const r = await fetch(`${LINE}/oauth2/v3/token`, {
    method: "POST",
    body: new URLSearchParams({ grant_type: "client_credentials", client_id: s.messaging_channel_id, client_secret: s.messaging_channel_secret }),
  });
  if (!r.ok) throw new Err(400, "チャネルIDかチャネルシークレットが正しくありません");
  return (await r.json()).access_token as string;
}
async function line(token: string, path: string, body?: unknown, method = body ? "POST" : "GET") {
  const r = await fetch(LINE + path, {
    method, headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const t = await r.text();
  if (!r.ok) { console.error("line", path, r.status, t.slice(0, 300)); throw new Err(502, `LINE側でエラーになりました（${r.status}）`); }
  return t ? JSON.parse(t) : {};
}
const liffUrl = (s: Row, page = "") => `https://liff.line.me/${s.liff_id}${page ? `?p=${page}` : ""}`;
const card = (s: Row, alt: string, lead: string, label: string, page: string) => ({
  type: "flex", altText: alt,
  contents: {
    type: "bubble",
    body: { type: "box", layout: "vertical", contents: [{ type: "text", text: lead, wrap: true, size: "md" }] },
    footer: { type: "box", layout: "vertical", contents: [{ type: "button", style: "primary", color: "#111111", action: { type: "uri", label, uri: liffUrl(s, page) } }] },
  },
});
// 送れなくても本体の処理は止めず、結果だけ返す
async function push(userIds: string[], msg: Row): Promise<{ sent: number; reason?: string }> {
  userIds = userIds.filter(Boolean); // LINEとつながっていない人は飛ばす
  if (!userIds.length) return { sent: 0 };
  try {
    const s = await settings();
    const token = await botToken(s);
    const left = await quotaLeft(token);
    if (left !== null && left < userIds.length) return { sent: 0, reason: `今月の残りが${left}通で足りません` };
    await line(token, "/v2/bot/message/multicast", { to: userIds, messages: [msg] });
    return { sent: userIds.length };
  } catch (e) { return { sent: 0, reason: e instanceof Err ? e.message : "LINEに送れませんでした" }; }
}
async function quotaLeft(token: string): Promise<number | null> {
  const q = await line(token, "/v2/bot/message/quota");
  if (q.type !== "limited") return null;
  const c = await line(token, "/v2/bot/message/quota/consumption");
  return Math.max(0, q.value - c.totalUsage);
}

// 人ごとのメニュー切り替え。失敗しても登録そのものは止めない
async function linkMenu(ids: string[], fresh: boolean) {
  ids = ids.filter(Boolean);
  try {
    const s = await settings(), id = fresh ? s.richmenu_new_id : s.richmenu_id;
    if (ids.length && id) await line(await botToken(s), "/v2/bot/richmenu/bulk/link", { richMenuId: id, userIds: ids });
  } catch { console.error("richmenu link failed"); }
}

async function webhook(req: Request) {
  const raw = await req.text();
  const s = await settings();
  if (!s.messaging_channel_secret) throw new Err(401, "not connected");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(s.messaging_channel_secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  let sig: BufferSource;
  try { sig = Uint8Array.from(atob(req.headers.get("x-line-signature") ?? ""), (c) => c.charCodeAt(0)); } catch { throw new Err(401, "bad signature"); }
  if (!(await crypto.subtle.verify("HMAC", key, sig, new TextEncoder().encode(raw)))) throw new Err(401, "bad signature");
  const replies = (JSON.parse(raw).events ?? []).map((ev: Row) => {
    if (!ev.replyToken || ev.source?.type !== "user") return null;
    if (ev.type === "follow") {
      return [ev.replyToken, card(s, "スタッフページのご案内", "キレイ鶴見店 スタッフ専用の窓口です。\n店から届いたスタッフページのリンクを先に一度開いてから、下のボタンで開いてください。ここに通知が届くようになります。", "スタッフページを開く", "")];
    }
    const t = ev.type === "message" && ev.message?.type === "text" ? ev.message.text.trim() : "";
    const hit = ({ "シフト": ["シフト希望の提出はこちらです。", "シフト希望を出す", "shift"], "お知らせ": ["お知らせはこちらです。", "お知らせを見る", "notice"], "書類": ["書類の確認と提出はこちらです。", "書類を開く", "docs"], "報告": ["営業後の報告はこちらです。", "写真で報告する", "report"], "タイムカード": ["タイムカードは、月の最後の出勤日に表と裏を送ってください。", "タイムカードを送る", "card"], "準備": ["入社の準備はこちらです。", "準備を進める", "home"] } as Row)[t];
    return hit ? [ev.replyToken, card(s, hit[1], hit[0], hit[1], hit[2])] : null; // それ以外の文章は記録せず、店の人がチャットで返す
  }).filter(Boolean);
  if (replies.length && s.liff_id) {
    const token = await botToken(s);
    await Promise.allSettled(replies.map(([replyToken, m]: Row) => line(token, "/v2/bot/message/reply", { replyToken, messages: [m] })));
  }
  return {};
}

// ── 書類置き場 ───────────────────────────────────────
const store = async (path: string, init: RequestInit = {}) => {
  const k = env("SUPABASE_SERVICE_ROLE_KEY");
  const r = await fetch(`${env("SUPABASE_URL")}/storage/v1${path}`, { ...init, headers: { Authorization: `Bearer ${k}`, apikey: k, "Content-Type": "application/json", ...(init.headers ?? {}) } });
  if (!r.ok) { console.error("storage", path.split("?")[0], r.status); throw new Err(502, "ファイルの処理に失敗しました。もう一度お試しください"); }
  return r.json();
};
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "application/pdf": "pdf" };
async function uploadUrl(folder: string, mime: unknown) {
  const ext = EXT[String(mime)] ?? bad("写真（JPEG・PNG）かPDFを選んでください");
  const path = `${folder}/${crypto.randomUUID()}.${ext}`;
  const r = await store(`/object/upload/sign/${BUCKET}/${path}`, { method: "POST", body: "{}" });
  return { path, url: `${env("PUBLIC_SUPABASE_URL", env("SUPABASE_URL"))}/storage/v1${r.url}` };
}
const exists = async (path: string) => { try { await store(`/object/info/${BUCKET}/${path}`); return true; } catch { return false; } };
async function viewUrl(path: string) {
  const r = await store(`/object/sign/${BUCKET}/${path}`, { method: "POST", body: JSON.stringify({ expiresIn: 300 }) });
  return `${env("PUBLIC_SUPABASE_URL", env("SUPABASE_URL"))}/storage/v1${r.signedURL}`;
}

// ── ログイン ─────────────────────────────────────────
async function login(b: Row) {
  const s = await settings();
  if (!s.login_channel_id) throw new Err(409, "準備中です");
  const r = await fetch(`${LINE}/oauth2/v2.1/verify`, { method: "POST", body: new URLSearchParams({ id_token: String(b.id_token ?? ""), client_id: s.login_channel_id }) });
  if (!r.ok) throw new Err(401, "LINEのログインが切れました。開き直してください");
  const sub = (await r.json()).sub as string;
  let [m] = await sql`select id, name, role, status from kirei_staff.members where line_user_id = ${sub}`;
  if (!m) {
    if (!b.name) return { state: "new" };
    [m] = await sql`insert into kirei_staff.members (line_user_id, name, kind) values (${sub}, ${text(b.name, 40, "お名前")}, ${b.kind === "new" ? "new" : "current"})
      on conflict (line_user_id) do update set line_user_id = excluded.line_user_id returning id, name, role, status`;
    await log(m.id, "register");
  }
  if (m.status !== "active") return { state: m.status, name: m.name };
  const token = hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
  await sql`delete from kirei_staff.sessions where expires_at < now()`;
  await sql`insert into kirei_staff.sessions values (${await sha(token)}, ${m.id}, now() + interval '12 hours')`;
  return { state: "active", token };
}
async function whoami(req: Request) {
  const t = req.headers.get("x-staff-session") ?? "";
  const [m] = await sql`select m.* from kirei_staff.sessions s join kirei_staff.members m on m.id = s.member_id
    where s.token_hash = ${await sha(t)} and s.expires_at > now() and m.status = 'active'`;
  if (!m) throw new Err(401, "ログインし直してください");
  return m;
}

// ── スタッフの操作 ─────────────────────────────────────
function checkDays(month: string, days: Row) {
  const n = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate();
  if (!days || typeof days !== "object") bad("シフト希望が空です");
  const out: Row = {};
  for (let d = 1; d <= n; d++) {
    const v = days[d];
    if (v?.k === "ok" || v?.k === "off") out[d] = { k: v.k };
    else if (v?.k === "time" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v.from) && /^([01]\d|2[0-3]):[0-5]\d$/.test(v.to) && v.from < v.to) out[d] = { k: "time", from: v.from, to: v.to };
    else bad(`${d}日が未入力です`);
  }
  return out;
}
const actions: Record<string, (m: Row, b: Row) => Promise<unknown>> = {
  async home(m) {
    const [periods, notices, docs, reports] = await Promise.all([
      sql`select to_char(p.month,'YYYY-MM') as month, p.deadline::text, p.note, p.status, w.days, w.want_days, w.note as wish_note, w.submitted_at
        from kirei_staff.shift_periods p left join kirei_staff.shift_wishes w on w.month = p.month and w.member_id = ${m.id}
        where p.month >= date_trunc('month', now() at time zone 'Asia/Tokyo') - interval '1 month' order by p.month`,
      sql`select n.id, n.kind, n.title, n.body, n.file_name, n.created_at, t.read_at from kirei_staff.notice_targets t
        join kirei_staff.notices n on n.id = t.notice_id where t.member_id = ${m.id} order by n.created_at desc limit 50`,
      sql`select id, title, way, is_contract, status, note, due_on::text, file_name from kirei_staff.documents where member_id = ${m.id} order by created_at`,
      sql`select id, report_on::text, note, cardinality(paths) as n, sent_at from kirei_staff.reports where member_id = ${m.id} and status = 'sent' order by sent_at desc limit 10`,
    ]);
    return { me: { id: m.id, name: m.name, role: m.role, kind: m.kind, e_delivery: m.e_delivery }, today: todayJst(), periods, notices, docs, reports };
  },
  async shift_submit(m, b) {
    const month = month1(b.month);
    const [p] = await sql`select status, deadline::text from kirei_staff.shift_periods where month = ${month}`;
    if (!p || p.status !== "open") bad("この月の受付は終わりました。店に連絡してください");
    const days = checkDays(month, b.days);
    const want = b.want_days === null || b.want_days === "" || b.want_days === undefined ? null : Number(b.want_days);
    if (want !== null && !(Number.isInteger(want) && want >= 0 && want <= 31)) bad("希望日数は0〜31で入力してください");
    const note = text(b.note, 500, "連絡", false);
    await sql`insert into kirei_staff.shift_wishes (member_id, month, days, want_days, note) values (${m.id}, ${month}, ${sql.json(days)}, ${want}, ${note})
      on conflict (member_id, month) do update set days = excluded.days, want_days = excluded.want_days, note = excluded.note, submitted_at = now()`;
    await log(m.id, "shift_submit", { month });
    return {};
  },
  async notice_read(m, b) {
    if (!isUuid(b.id)) bad("お知らせが見つかりません");
    await sql`update kirei_staff.notice_targets set read_at = coalesce(read_at, now()) where notice_id = ${b.id} and member_id = ${m.id}`;
    return {};
  },
  async notice_file(m, b) {
    const [n] = isUuid(b.id) ? await sql`select n.file_path from kirei_staff.notices n where n.id = ${b.id} and n.file_path is not null
      and (${m.role === "admin"} or exists (select 1 from kirei_staff.notice_targets t where t.notice_id = n.id and t.member_id = ${m.id}))` : [];
    if (!n) throw new Err(404, "ファイルが見つかりません");
    return { url: await viewUrl(n.file_path) };
  },
  async consent(m, b) {
    if (b.value !== "yes" && b.value !== "no") bad("どちらかを選んでください");
    await sql`update kirei_staff.members set e_delivery = ${b.value}, e_delivery_at = now() where id = ${m.id}`;
    await log(m.id, "e_delivery", { value: b.value });
    return {};
  },
  async doc_upload(m, b) {
    const d = await myDoc(m, b.id);
    if (d.way !== "upload" || d.status === "done") bad("この書類は、ここからは出せません");
    const u = await uploadUrl(`${m.id}/${d.id}`, b.mime);
    await sql`update kirei_staff.documents set pending_path = ${u.path} where id = ${d.id}`;
    return { url: u.url };
  },
  async doc_uploaded(m, b) {
    const d = await myDoc(m, b.id);
    if (d.way !== "upload" || d.status === "done" || !d.pending_path || !(await exists(d.pending_path))) bad("ファイルが届いていません。もう一度お試しください");
    await sql`update kirei_staff.documents set file_path = pending_path, pending_path = null, file_name = ${text(b.name, 120, "ファイル名", false) || "提出した書類"}, status = 'submitted', updated_at = now() where id = ${d.id}`;
    await log(m.id, "doc_submit", { id: d.id });
    return {};
  },
  async doc_file(m, b) {
    const [d] = isUuid(b.id) ? await sql`select * from kirei_staff.documents where id = ${b.id} and file_path is not null and (member_id = ${m.id} or ${m.role === "admin"})` : [];
    if (!d) throw new Err(404, "ファイルが見つかりません");
    await log(m.id, "doc_view", { id: d.id });
    return { url: await viewUrl(d.file_path) };
  },
  async doc_ack(m, b) {
    const d = await myDoc(m, b.id);
    if (d.way !== "give" || !d.file_path) bad("この書類は確認の対象ではありません");
    await sql`update kirei_staff.documents set status = 'done', updated_at = now() where id = ${d.id}`;
    await log(m.id, "doc_ack", { id: d.id, title: d.title });
    return {};
  },
  // 営業後の報告：写真の置き場所を用意 → 送り終わったら確定して店に知らせる
  async report_start(m, b) {
    if (!isDate(b.report_on) || b.report_on > todayJst()) bad("営業日を確認してください");
    const mimes = Array.isArray(b.mimes) ? b.mimes : [];
    if (mimes.length < 1 || mimes.length > 10) bad("写真は1〜10枚にしてください");
    const note = text(b.note, 1000, "連絡", false);
    const ups = await Promise.all(mimes.map((x: unknown) => uploadUrl(`reports/${b.report_on}`, x)));
    const [r] = await sql`insert into kirei_staff.reports (member_id, report_on, note, paths) values (${m.id}, ${b.report_on}, ${note}, ${ups.map((u) => u.path)}) returning id`;
    return { id: r.id, urls: ups.map((u) => u.url) };
  },
  async report_done(m, b) {
    const [r] = isUuid(b.id) ? await sql`select id, report_on::text, paths from kirei_staff.reports where id = ${b.id} and member_id = ${m.id} and status = 'uploading'` : [];
    if (!r) throw new Err(404, "報告が見つかりません");
    if (!(await Promise.all(r.paths.map(exists))).every(Boolean)) bad("届いていない写真があります。もう一度送ってください");
    await sql`update kirei_staff.reports set status = 'sent', sent_at = now() where id = ${r.id}`;
    await log(m.id, "report", { id: r.id, n: r.paths.length });
    const to = await sql`select line_user_id from kirei_staff.members where role = 'admin' and status = 'active' and id <> ${m.id}`;
    const [, mm, dd] = r.report_on.split("-").map(Number);
    await push(to.map((x: Row) => x.line_user_id), card(await settings(), "営業報告が届きました", `${mm}月${dd}日の営業報告が届きました（${m.name}さん・写真${r.paths.length}枚）。`, "報告を見る", "report"));
    return {}; // 店への通知が送れなくても、報告は届いている
  },
  async doc_posted(m, b) {
    const d = await myDoc(m, b.id);
    if (d.way !== "post" || d.status !== "waiting") bad("この書類は郵送の対象ではありません");
    await sql`update kirei_staff.documents set status = 'submitted', updated_at = now() where id = ${d.id}`;
    return {};
  },
};
async function myDoc(m: Row, id: unknown) {
  const [d] = isUuid(id) ? await sql`select * from kirei_staff.documents where id = ${id} and member_id = ${m.id}` : [];
  if (!d) throw new Err(404, "書類が見つかりません");
  return d;
}

// ── 店側の操作（admin だけ） ─────────────────────────────
const admin: Record<string, (m: Row, b: Row) => Promise<unknown>> = {
  async a_home() {
    const s = await settings();
    const [members, periods, wishes, notices, docs, reports] = await Promise.all([
      sql`select id, name, role, status, kind, e_delivery, created_at from kirei_staff.members order by status = 'pending' desc, created_at`,
      sql`select to_char(month,'YYYY-MM') as month, deadline::text, note, status from kirei_staff.shift_periods order by month desc limit 6`,
      sql`select member_id, to_char(month,'YYYY-MM') as month, days, want_days, note, submitted_at from kirei_staff.shift_wishes
        where month >= now() - interval '7 months'`,
      sql`select n.id, n.kind, n.title, n.created_at, n.file_name, json_agg(json_build_object('member_id', t.member_id, 'read', t.read_at is not null)) as targets
        from kirei_staff.notices n join kirei_staff.notice_targets t on t.notice_id = n.id group by n.id order by n.created_at desc limit 20`,
      sql`select id, member_id, title, way, is_contract, status, due_on::text, file_name from kirei_staff.documents order by created_at`,
      sql`select id, member_id, report_on::text, note, cardinality(paths) as n, sent_at, seen_at from kirei_staff.reports where status = 'sent' order by report_on desc, sent_at desc limit 62`,
    ]);
    let left: number | null | undefined;
    if (s.connected_at) { try { left = await quotaLeft(await botToken(s)); } catch { /* 表示しないだけ */ } }
    return { today: todayJst(), members, periods, wishes, notices, docs, reports, line: { connected: !!s.connected_at, name: s.bot_name, basic_id: s.basic_id, left } };
  },
  async a_member(m, b) {
    if (!isUuid(b.id) || !["active", "stopped"].includes(b.status)) bad("操作が正しくありません");
    if (b.id === m.id) bad("自分自身は変更できません");
    if (b.kind !== undefined && !["new", "current"].includes(b.kind)) bad("区分が正しくありません");
    const [t] = await sql`update kirei_staff.members set status = ${b.status}, name = ${text(b.name, 40, "お名前")}, kind = coalesce(${b.kind ?? null}, kind),
      approved_at = case when ${b.status} = 'active' then coalesce(approved_at, now()) else approved_at end where id = ${b.id} returning line_user_id, kind`;
    if (!t) throw new Err(404, "スタッフが見つかりません");
    if (b.status === "stopped") await sql`delete from kirei_staff.sessions where member_id = ${b.id}`;
    await log(m.id, "member_" + b.status, { id: b.id, kind: t.kind });
    if (b.status !== "active") return {};
    const fresh = t.kind === "new";
    // 新しい人には、入社までに必要な3つを最初から並べておく
    if (fresh) await sql`insert into kirei_staff.documents (member_id, title, way, note) select ${b.id}::uuid, x.t, x.w, x.n from (values
      ('写真付きの履歴書', 'upload', '全体が読めるように撮ってください。'), ('美容師免許証のコピー', 'upload', '文字が読めるように撮ってください。'),
      ('医師の診断書', 'post', '感染症がないことを確認する診断書です。保健所への提出に使います。')) x(t, w, n)
      where not exists (select 1 from kirei_staff.documents where member_id = ${b.id})`;
    await linkMenu([t.line_user_id], fresh);
    if (!b.notify) return {};
    return push([t.line_user_id], fresh ? card(await settings(), "登録が完了しました", "登録が完了しました。入社までに用意していただくものを確認してください。", "準備を進める", "home")
      : card(await settings(), "登録が完了しました", "登録が完了しました。シフト希望、写真での報告、書類の確認ができます。", "開く", ""));
  },
  async a_period(m, b) {
    const month = month1(b.month);
    if (!isDate(b.deadline)) bad("締切日を入力してください");
    if (!["open", "closed"].includes(b.status)) bad("受付の状態が正しくありません");
    await sql`insert into kirei_staff.shift_periods (month, deadline, note, status) values (${month}, ${b.deadline}, ${text(b.note, 300, "ひとこと", false)}, ${b.status})
      on conflict (month) do update set deadline = excluded.deadline, note = excluded.note, status = excluded.status`;
    await log(m.id, "period", { month, status: b.status });
    return {};
  },
  async a_remind(m, b) {
    const month = month1(b.month);
    const [p] = await sql`select deadline::text from kirei_staff.shift_periods where month = ${month} and status = 'open'`;
    if (!p) bad("受付中の月ではありません");
    const t = await sql`select line_user_id from kirei_staff.members m where status = 'active' and role = 'staff'
      and not exists (select 1 from kirei_staff.shift_wishes w where w.member_id = m.id and w.month = ${month})`;
    await log(m.id, "remind", { month, n: t.length });
    const mm = +month.slice(5, 7), [, dm, dd] = p.deadline.split("-").map(Number);
    return push(t.map((x: Row) => x.line_user_id), card(await settings(), `${mm}月のシフト希望をお願いします`, `${mm}月のシフト希望をお願いします。\n締切は${dm}月${dd}日です。`, "シフト希望を出す", "shift"));
  },
  async a_upload(_m, b) { return uploadUrl(b.for === "notice" ? "notices" : "give", b.mime); },
  async a_notice(m, b) {
    const title = text(b.title, 60, "件名"), body = text(b.body, 2000, "本文", false);
    const kind = b.kind === "shift" ? "shift" : "notice";
    const ids = Array.isArray(b.to) ? b.to.filter(isUuid) : [];
    const t = ids.length ? await sql`select id, line_user_id from kirei_staff.members where status = 'active' and id in ${sql(ids)}` : [];
    if (!t.length) bad("送る相手を選んでください");
    const path = await given(b.path, "notices/");
    const n = await sql.begin(async (tx: Row) => {
      const [n] = await tx`insert into kirei_staff.notices (kind, title, body, file_path, file_name, created_by)
        values (${kind}, ${title}, ${body}, ${path}, ${path ? text(b.file_name, 120, "ファイル名", false) || "添付ファイル" : null}, ${m.id}) returning id`;
      await tx`insert into kirei_staff.notice_targets ${tx(t.map((x: Row) => ({ notice_id: n.id, member_id: x.id })))}`;
      return n;
    });
    await log(m.id, "notice", { id: n.id, n: t.length });
    if (!b.notify) return { sent: 0 };
    // 本文はLINEに出さず、件名だけ。中身はログインして読む
    const r = await push(t.map((x: Row) => x.line_user_id), card(await settings(), kind === "shift" ? "シフトが確定しました" : "お知らせがあります", title, "内容を見る", "notice"));
    if (r.sent) await sql`update kirei_staff.notice_targets set pushed_at = now() where notice_id = ${n.id}`;
    return r;
  },
  async a_doc_add(m, b) {
    if (!isUuid(b.member_id)) bad("スタッフを選んでください");
    const [t] = await sql`select * from kirei_staff.members where id = ${b.member_id} and status = 'active'`;
    if (!t) throw new Err(404, "スタッフが見つかりません");
    if (!["give", "upload", "post"].includes(b.way)) bad("受け渡しの方法を選んでください");
    const title = text(b.title, 60, "書類名"), contract = !!b.is_contract;
    if (b.way === "upload" && /マイナンバー|個人番号|診断書/.test(title)) bad("マイナンバーと診断書は画像で集めず、「郵送」にしてください");
    if (b.way === "give" && contract && t.e_delivery !== "yes") bad(`${t.name}さんは、契約書をLINEで受け取る希望を出していません。紙で渡してください`);
    const path = b.way === "give" ? await given(b.path, "give/") : null;
    if (b.way === "give" && !path) bad("渡すファイルを選んでください");
    if (b.due_on && !isDate(b.due_on)) bad("期限の日付が正しくありません");
    const [d] = await sql`insert into kirei_staff.documents (member_id, title, way, is_contract, note, due_on, file_path, file_name)
      values (${t.id}, ${title}, ${b.way}, ${contract}, ${text(b.note, 300, "説明", false)}, ${b.due_on || null}, ${path}, ${path ? text(b.file_name, 120, "ファイル名", false) || title : null}) returning id`;
    await log(m.id, "doc_add", { id: d.id, to: t.id });
    if (!b.notify) return { sent: 0 };
    return push([t.line_user_id], card(await settings(), "書類のお願い", "書類のお知らせがあります。内容を確認してください。", "書類を開く", "docs"));
  },
  async a_report(m, b) {
    const [r] = isUuid(b.id) ? await sql`update kirei_staff.reports set seen_at = coalesce(seen_at, now()) where id = ${b.id} and status = 'sent' returning paths` : [];
    if (!r) throw new Err(404, "報告が見つかりません");
    await log(m.id, "report_view", { id: b.id });
    return { urls: await Promise.all(r.paths.map(viewUrl)) };
  },
  async a_report_delete(m, b) {
    const [r] = isUuid(b.id) ? await sql`select paths from kirei_staff.reports where id = ${b.id}` : [];
    if (!r) throw new Err(404, "報告が見つかりません");
    await store(`/object/${BUCKET}`, { method: "DELETE", body: JSON.stringify({ prefixes: r.paths }) });
    await sql`delete from kirei_staff.reports where id = ${b.id}`;
    await log(m.id, "report_delete", { id: b.id });
    return {};
  },
  async a_doc_status(m, b) {
    if (!isUuid(b.id) || !["waiting", "done"].includes(b.status)) bad("操作が正しくありません");
    const [d] = await sql`update kirei_staff.documents set status = ${b.status}, updated_at = now() where id = ${b.id} and way <> 'give' returning id`;
    if (!d) throw new Err(404, "書類が見つかりません");
    await log(m.id, "doc_" + b.status, { id: b.id });
    return {};
  },
  // 公式アカウントをつなぐ：確認 → Webhook → メニュー まで一度に設定
  async a_connect(m, b) {
    const s = await settings();
    if (!s.liff_id) bad("先にLIFFの設定が必要です");
    const cid = text(b.channel_id, 20, "チャネルID"), sec = text(b.channel_secret, 64, "チャネルシークレット");
    if (!/^\d+$/.test(cid)) bad("チャネルIDは数字だけです");
    const token = await botToken({ messaging_channel_id: cid, messaging_channel_secret: sec });
    const info = await line(token, "/v2/bot/info");
    await line(token, "/v2/bot/channel/webhook/endpoint", { endpoint: `${env("PUBLIC_SUPABASE_URL", env("SUPABASE_URL"))}/functions/v1/kirei-staff/webhook` }, "PUT");
    // メニューは2種類。登録前と新しい人は「準備」、今いる人は「シフト・写真・お知らせ・書類」
    const make = async (name: string, file: string, pages: string[]) => {
      const w = Math.floor(2500 / pages.length);
      const menu = await line(token, "/v2/bot/richmenu", {
        size: { width: 2500, height: 843 }, selected: true, name, chatBarText: "メニュー",
        areas: pages.map((p, i) => ({ bounds: { x: i * w, y: 0, width: w, height: 843 }, action: { type: "uri", uri: liffUrl(s, p) } })),
      });
      const img = await fetch(`${SITE}/staff/${file}`);
      if (!img.ok) throw new Err(502, "メニュー画像を読み込めませんでした");
      const up = await fetch(`${LINE_DATA}/v2/bot/richmenu/${menu.richMenuId}/content`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "image/png" }, body: await img.arrayBuffer() });
      if (!up.ok) throw new Err(502, "メニュー画像を登録できませんでした");
      return menu.richMenuId as string;
    };
    const cur = await make("kirei-staff", "richmenu.png", ["shift", "report", "notice", "docs"]), fresh = await make("kirei-staff-new", "richmenu-new.png", ["home", "shift", "notice"]);
    await line(token, `/v2/bot/user/all/richmenu/${fresh}`, {});
    await sql`update kirei_staff.settings set messaging_channel_id = ${cid}, messaging_channel_secret = ${sec}, bot_user_id = ${info.userId}, bot_name = ${info.displayName},
      basic_id = ${info.basicId}, richmenu_id = ${cur}, richmenu_new_id = ${fresh}, connected_at = now(), updated_at = now()`;
    await linkMenu((await sql`select line_user_id from kirei_staff.members where status = 'active' and kind = 'current' and line_user_id is not null`).map((x: Row) => x.line_user_id), false);
    await log(m.id, "connect", { bot: info.basicId });
    return { name: info.displayName };
  },
};
async function given(p: unknown, prefix: string) {
  if (!p) return null;
  if (typeof p !== "string" || !new RegExp(`^${prefix}[0-9a-f-]{36}\\.(jpg|png|pdf)$`).test(p) || !(await exists(p))) bad("ファイルが届いていません。選び直してください");
  return p as string;
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin") ?? "";
  const cors: Record<string, string> = {
    "Access-Control-Allow-Origin": ORIGINS.includes(origin) ? origin : SITE, Vary: "Origin",
    "Access-Control-Allow-Headers": "content-type, x-staff-session", "Cache-Control": "no-store",
  };
  const out = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    if (req.method !== "POST") throw new Err(405, "POST only");
    const path = new URL(req.url).pathname;
    if (path.endsWith("/webhook")) return out(await webhook(req));
    if (!path.endsWith("/api")) throw new Err(404, "not found");
    const b = await req.json().catch(() => bad("送信内容を読み取れませんでした"));
    if (b.action === "config") return out({ liff_id: (await settings()).liff_id });
    if (b.action === "login") return out(await login(b));
    const m = await whoami(req);
    const isAdminAct = Object.hasOwn(admin, b.action);
    if (isAdminAct && m.role !== "admin") throw new Err(403, "この操作はできません");
    const f = isAdminAct ? admin[b.action] : Object.hasOwn(actions, b.action) ? actions[b.action] : null;
    if (!f) throw new Err(404, "not found");
    return out(await f(m, b));
  } catch (e) {
    if (e instanceof Err) return out({ error: e.message }, e.status);
    console.error(e);
    return out({ error: "うまくいきませんでした。時間をおいてもう一度お試しください" }, 500);
  }
});

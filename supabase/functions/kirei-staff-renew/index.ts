// キレイ鶴見店 1年契約の更新書（kirei-staff と同じログインを使う）。
//   店が条件を確認して署名・送付 → スタッフが画面に手書き、または紙に書いて写真で提出 → 店が確認して控えを保存
import postgres from "npm:postgres@3.4.5";

const env = (k: string, d = "") => Deno.env.get(k) ?? d;
const LINE = env("LINE_API_BASE", "https://api.line.me");
const SITE = env("STAFF_SITE", "https://kirei-tsurumi.com");
const BUCKET = "kirei-staff-docs";
const ORIGINS = [SITE, "https://www.kirei-tsurumi.com"];
const sql = postgres(env("SUPABASE_DB_URL"), { prepare: false, max: 3, idle_timeout: 20 });

// deno-lint-ignore no-explicit-any
type Row = any;
class Err extends Error { constructor(public status: number, msg: string) { super(msg); } }
const bad = (m: string): never => { throw new Err(400, m); };
const sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((x) => x.toString(16).padStart(2, "0")).join("");
const isUuid = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f-]{36}$/.test(s);
const isDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);
const date = (v: unknown, name: string) => isDate(v) ? v : bad(`${name}を入力してください`);
const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
// 1年後の前日（2/29始まりは翌年2/28まで）
const yearEnd = (d: string, years = 1) => {
  const [y, m, x] = d.split("-").map(Number);
  const t = m === 2 && x === 29 ? Date.UTC(y + years, 2, 1) : Date.UTC(y + years, m - 1, x);
  return addDays(new Date(t).toISOString().slice(0, 10), -1);
};
const jp = (d: string) => { const [y, m, x] = d.split("-").map(Number); return `${y}年${m}月${x}日`; };
const yen = (n: number) => n.toLocaleString("ja-JP") + "円";
const log = (m: string, action: string, detail: Row = {}) => sql`insert into kirei_staff.audit_log (member_id, action, detail) values (${m}, ${action}, ${sql.json(detail)})`;
const sign = (v: unknown) => {
  if (typeof v !== "string" || !/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$/.test(v)) bad("署名を書いてください");
  if ((v as string).length > 300_000) bad("署名の画像が大きすぎます。書き直してください");
  return v as string;
};

// 契約の条件。前回の雇用契約書（2026-12-29）と同じ内容で、更新時に示す必要のある項目を省かずに載せる
function compose(m: Row, o: Row) {
  const over5 = o.end_on > yearEnd(m.hired_on, 5);
  const rows = [
    ["氏名", `${m.name} 様`], ["雇用区分", "パートタイマー（短時間・有期雇用）"], ["最初の雇入れ日", jp(m.hired_on)],
    ["更新後の契約期間", `${jp(o.start_on)}から${jp(o.end_on)}まで（1年間・期間の定めあり）`],
    ["次回の更新", "1年ごとに更新する場合がある。面談のうえ、勤務成績・勤務態度、能力、業務量、会社の経営状況により判断する。更新しない場合は満了日の30日前までに伝える"],
    ["更新の上限", "なし（更新回数・通算期間とも）"],
    ["働く場所", "キレイ鶴見店（横浜市鶴見区鶴見中央5-10-8 コーポ如月101）。変更の範囲：変更なし"],
    ["仕事の内容", "白髪染めのカウンセリングと施術、シャンプー、受付・会計・予約対応、ヘアケア商品の案内、清掃・準備。変更の範囲：変更なし"],
    ["勤務時間と休憩", "始業10:00。終業は次の区分による。A 18:00（休憩45分）／B 17:00（45分）／C 16:00（15分）／D 15:00（15分）／E 14:00（なし）／F 13:00（なし）"],
    ["シフト", "曜日・日数・区分は固定せず、本人が毎月出す希望をもとに決める。会社は前月末日までにシフト表で知らせ、決まった後の変更は双方の合意による"],
    ["時間外労働", "原則なし。ほかの勤務先の労働時間と合わせて、1日8時間・週40時間を超えないようにシフトを組む"],
    ["休日", "シフト表に勤務の指定がない日（店の定休日を含む）。毎週1日以上、または4週に4日以上"],
    ["年次有給休暇", "法定どおり。勤続年数は最初の雇入れ日から通算する"],
    ["時給", `平日 ${yen(o.wage_weekday)}／土曜・日曜・祝日 ${yen(o.wage_holiday)}`],
    ["通勤手当", "届け出た経路の公共交通機関の往復運賃を、出勤日数分支給する"],
    ["割増賃金", "法定時間外25%、法定休日35%、深夜（22時〜5時）25%"],
    ["締め日・支払日", "毎月末日締め、翌月10日払い（銀行休業日は前営業日）。本人名義の口座へ振込"],
    ["控除", "税金・社会保険料など、法令で定めるもの"],
    ["昇給・賞与・退職金", "昇給はあり（能力・勤務状況・業績により見直す。据え置くことがある）。賞与・退職金はなし"],
    ["退職・解雇", "自己都合で退職するときは原則30日前までに申し出る。双方が合意した日に契約を終えられ、合意は書面に残す。契約期間の途中の解雇は、やむを得ない事由があるときに限り、30日前に予告するか法定の解雇予告手当を支払う"],
    ["保険", "労災保険は適用。雇用保険、健康保険・厚生年金は、法令の加入条件を満たす場合に加入する"],
    ["期間の定めのない契約への転換", over5
      ? "この契約の期間中に、期間の定めのない契約への転換を申し込むことができる（労働契約法第18条）。転換後の労働条件は、契約期間を除いてこの契約と同じ"
      : "有期契約が通算5年を超えたときは、本人の申込みにより、期間の定めのない契約に変わる（労働契約法第18条）"],
    ["相談窓口", "AOKAE合同会社 代表社員（お店のLINE）。通常の労働者との待遇の違いの内容と理由も、ここに説明を求めることができる"],
  ];
  if (o.extra) rows.push(["この契約で変わること・特記", o.extra]);
  rows.push(["そのほか", "お客様の個人情報、会社とキレイ本部の営業上の情報を、在職中も退職後も外部に漏らさない。この契約に定めのないことは、労働基準法などの法令によるほか、双方が誠実に話し合って決める"]);
  return { title: "契約更新書（兼 労働条件通知書）", lead: "AOKAE合同会社（以下「会社」）と下記署名の従業員（以下「本人」）は、次の条件で雇用契約を更新します。", rows, company: "AOKAE合同会社（キレイ鶴見店） 代表社員" };
}

// ── LINE・ファイル ───────────────────────────────────
async function push(to: string, alt: string, lead: string, label: string): Promise<Row> {
  try {
    const [s] = await sql`select * from kirei_staff.settings`;
    if (!s.connected_at) return { sent: 0, reason: "LINE公式アカウントがまだつながっていません" };
    const r = await fetch(`${LINE}/oauth2/v3/token`, { method: "POST", body: new URLSearchParams({ grant_type: "client_credentials", client_id: s.messaging_channel_id, client_secret: s.messaging_channel_secret }) });
    const t = (await r.json()).access_token;
    const q = await fetch(`${LINE}/v2/bot/message/push`, {
      method: "POST", headers: { Authorization: "Bearer " + t, "Content-Type": "application/json" },
      body: JSON.stringify({ to, messages: [{ type: "flex", altText: alt, contents: { type: "bubble",
        body: { type: "box", layout: "vertical", contents: [{ type: "text", text: lead, wrap: true, size: "md" }] },
        footer: { type: "box", layout: "vertical", contents: [{ type: "button", style: "primary", color: "#8B5E6B", action: { type: "uri", label, uri: `https://liff.line.me/${s.liff_id}?p=docs` } }] } } }] }),
    });
    return q.ok ? { sent: 1 } : { sent: 0, reason: q.status === 429 ? "今月送れる通数を使い切っています" : `LINE側でエラーになりました（${q.status}）` };
  } catch { return { sent: 0, reason: "LINEに送れませんでした" }; }
}
const store = async (path: string, init: RequestInit = {}) => {
  const k = env("SUPABASE_SERVICE_ROLE_KEY");
  const r = await fetch(`${env("SUPABASE_URL")}/storage/v1${path}`, { ...init, headers: { Authorization: "Bearer " + k, apikey: k, "Content-Type": "application/json" } });
  if (!r.ok) throw new Err(502, "ファイルの処理に失敗しました。もう一度お試しください");
  return r.json();
};
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "application/pdf": "pdf" };
async function uploadTo(r: Row, mime: unknown) {
  const ext = EXT[String(mime)] ?? bad("写真（JPEG・PNG）かPDFを選んでください");
  const path = `renewals/${r.member_id}/${r.id}/${crypto.randomUUID()}.${ext}`;
  const u = await store(`/object/upload/sign/${BUCKET}/${path}`, { method: "POST", body: "{}" });
  await sql`update kirei_staff.renewals set pending_path = ${path} where id = ${r.id}`;
  return { url: `${env("SUPABASE_URL")}/storage/v1${u.url}` };
}
async function arrived(r: Row, ext = /\.(jpg|png|pdf)$/) {
  if (!r.pending_path || !ext.test(r.pending_path)) bad("ファイルが届いていません。もう一度お試しください");
  await store(`/object/info/${BUCKET}/${r.pending_path}`).catch(() => bad("ファイルが届いていません。もう一度お試しください"));
}

async function whoami(req: Request) {
  const [m] = await sql`select m.* from kirei_staff.sessions s join kirei_staff.members m on m.id = s.member_id
    where s.token_hash = ${await sha(req.headers.get("x-staff-session") ?? "")} and s.expires_at > now() and m.status = 'active'`;
  if (!m) throw new Err(401, "ログインし直してください");
  return m;
}
async function pick(id: unknown, status: string[], member?: string) {
  const [r] = isUuid(id) ? await sql`select *, start_on::text, end_on::text, due_on::text from kirei_staff.renewals where id = ${id}` : [];
  if (!r || (member && (r.member_id !== member || r.status === "draft"))) throw new Err(404, "契約更新書が見つかりません");
  if (!status.includes(r.status)) bad("すでに状態が変わっています。開き直してください");
  return r;
}

const actions: Record<string, (m: Row, b: Row, req: Request) => Promise<unknown>> = {
  async r_home(m) {
    const list = await sql`select id, start_on::text, end_on::text, due_on::text, way, status, method, signed_at, body_hash,
        case when way = 'screen' then body end as body, company_sign, member_sign, (file_path is not null and (way = 'screen' or status = 'done')) as has_file
      from kirei_staff.renewals where member_id = ${m.id} and status in ('waiting','talk','signed','done') order by start_on desc`;
    return { renewals: list };
  },
  async r_sign(m, b, req) {
    const r = await pick(b.id, ["waiting", "talk"], m.id);
    if (r.way !== "screen") bad("この契約更新書は紙でお渡しします");
    if (b.hash !== r.body_hash) bad("内容が変わっています。開き直して、もう一度読んでください");
    const [ok] = await sql`update kirei_staff.renewals set member_sign = ${sign(b.png)}, method = 'screen', status = 'signed', signed_at = now(), signed_ua = ${(req.headers.get("user-agent") ?? "").slice(0, 300)}
      where id = ${r.id} and status in ('waiting','talk') returning id`;
    if (!ok) bad("すでに状態が変わっています。開き直してください");
    await log(m.id, "renew_sign", { id: r.id, hash: r.body_hash });
    return {};
  },
  async r_talk(m, b) {
    const r = await pick(b.id, ["waiting"], m.id);
    await sql`update kirei_staff.renewals set status = 'talk' where id = ${r.id}`;
    await log(m.id, "renew_talk", { id: r.id });
    return {};
  },
  async r_photo(m, b) { return uploadTo(await pick(b.id, ["waiting", "talk"], m.id), b.mime); },
  async r_photo_done(m, b) {
    const r = await pick(b.id, ["waiting", "talk"], m.id);
    await arrived(r);
    await sql`update kirei_staff.renewals set photo_path = pending_path, pending_path = null, method = 'paper', status = 'signed', signed_at = now() where id = ${r.id}`;
    await log(m.id, "renew_photo", { id: r.id });
    return {};
  },
  async r_file(m, b) {
    const isAdmin = m.role === "admin";
    const r = await pick(b.id, ["waiting", "talk", "signed", "done"], isAdmin ? undefined : m.id);
    if (!isAdmin && r.way === "paper" && r.status !== "done") bad("この契約更新書は紙でお渡しします");
    const path = b.photo && isAdmin ? r.photo_path : r.file_path;
    if (!path) throw new Err(404, "ファイルが見つかりません");
    await log(m.id, "renew_view", { id: r.id });
    const u = await store(`/object/sign/${BUCKET}/${path}`, { method: "POST", body: JSON.stringify({ expiresIn: 300 }) });
    return { url: `${env("SUPABASE_URL")}/storage/v1${u.signedURL}` };
  },
};
const admin: typeof actions = {
  async a_r_home() {
    const [contracts, renewals] = await Promise.all([
      sql`select id, hired_on::text, contract_start::text, contract_end::text, (contract_end - (now() at time zone 'Asia/Tokyo')::date) as days_left from kirei_staff.members where status = 'active' and role = 'staff'`,
      sql`select id, member_id, start_on::text, end_on::text, due_on::text, way, status, method, signed_at, file_path is not null as has_file, photo_path is not null as has_photo
        from kirei_staff.renewals where status in ('waiting','talk','signed','done') order by start_on desc`,
    ]);
    return { contracts, renewals };
  },
  async a_contract(m, b) {
    const hired = date(b.hired_on, "最初の雇入れ日"), start = date(b.start_on, "いまの契約の開始日");
    if (hired > start) bad("雇入れ日は、契約の開始日と同じか前にしてください");
    const [t] = isUuid(b.member_id) ? await sql`update kirei_staff.members set hired_on = ${hired}, contract_start = ${start}, contract_end = ${yearEnd(start)} where id = ${b.member_id} and role = 'staff' returning id` : [];
    if (!t) throw new Err(404, "スタッフが見つかりません");
    await log(m.id, "contract_set", { id: t.id });
    return { end_on: yearEnd(start) };
  },
  async a_renew_draft(m, b) {
    const [t] = isUuid(b.member_id) ? await sql`select *, hired_on::text, contract_end::text from kirei_staff.members where id = ${b.member_id} and status = 'active'` : [];
    if (!t) throw new Err(404, "スタッフが見つかりません");
    if (!t.hired_on || !t.contract_end) bad("先に、雇入れ日といまの契約の開始日を入れてください");
    const wage = (v: unknown, n: string) => { const x = Number(v); return Number.isInteger(x) && x >= 1000 && x <= 10000 ? x : bad(`${n}の時給を確認してください`); };
    const extra = typeof b.extra === "string" ? b.extra.trim() : "";
    if (extra.length > 500) bad("特記は500文字以内にしてください");
    const start_on = addDays(t.contract_end, 1), end_on = yearEnd(start_on);
    const body = compose(t, { start_on, end_on, wage_weekday: wage(b.wage_weekday, "平日"), wage_holiday: wage(b.wage_holiday, "土日祝"), extra });
    const [open] = await sql`select 1 from kirei_staff.renewals where member_id = ${t.id} and status in ('waiting','talk','signed')`;
    if (open) bad("送付済みの契約更新書があります。直すときは、先に取り消してください");
    const way = t.e_delivery === "yes" ? "screen" : "paper";
    await sql`delete from kirei_staff.renewals where member_id = ${t.id} and status = 'draft'`;
    const [r] = await sql`insert into kirei_staff.renewals (member_id, start_on, end_on, way, body, body_hash, due_on, created_by)
      values (${t.id}, ${start_on}, ${end_on}, ${way}, ${sql.json(body)}, ${await sha(JSON.stringify(body))}, ${date(b.due_on, "提出の期限")}, ${m.id}) returning id, body_hash`;
    return { id: r.id, hash: r.body_hash, way, body };
  },
  async a_renew_upload(_m, b) { return uploadTo(await pick(b.id, ["draft", "signed"]), "application/pdf"); },
  async a_renew_send(m, b) {
    const r = await pick(b.id, ["draft"]);
    await arrived(r, /\.pdf$/);
    try {
      await sql`update kirei_staff.renewals set company_sign = ${sign(b.png)}, file_path = pending_path, pending_path = null, status = 'waiting', sent_at = now() where id = ${r.id} and status = 'draft'`;
    } catch (e) { if ((e as Row).code === "23505") bad("送付済みの契約更新書があります"); throw e; }
    await log(m.id, "renew_send", { id: r.id, hash: r.body_hash });
    if (!b.notify) return { sent: 0 };
    const [t] = await sql`select line_user_id from kirei_staff.members where id = ${r.member_id}`;
    return push(t.line_user_id, "契約更新のご案内", r.way === "screen" ? `契約更新書をお送りしました。内容を読んで、${jp(r.due_on)}までに署名してください。気になる点は、署名の前に相談できます。` : `契約更新書を紙でお渡しします。${jp(r.due_on)}までに書いて出してください。`, "契約更新書を開く");
  },
  // 控えのPDFを作るための中身（署名入り）
  async a_renew_view(_m, b) {
    const r = await pick(b.id, ["waiting", "talk", "signed", "done"]);
    return { body: r.body, hash: r.body_hash, company_sign: r.company_sign, member_sign: r.member_sign, sent_at: r.sent_at, signed_at: r.signed_at };
  },
  async a_renew_done(m, b) {
    const r = await pick(b.id, ["waiting", "talk", "signed"]);
    if (r.status !== "signed" && r.way !== "paper") bad("まだ署名されていません");
    if (r.method === "screen") await arrived(r, /\.pdf$/);
    await sql.begin(async (tx: Row) => {
      await tx`update kirei_staff.renewals set status = 'done', done_at = now(), method = coalesce(method, 'paper'),
        file_path = case when method = 'screen' then pending_path else coalesce(photo_path, file_path) end, pending_path = null where id = ${r.id}`;
      await tx`update kirei_staff.members set contract_start = ${r.start_on}, contract_end = ${r.end_on} where id = ${r.member_id}`;
    });
    await log(m.id, "renew_done", { id: r.id });
    return {};
  },
  async a_renew_cancel(m, b) {
    const r = await pick(b.id, ["waiting", "talk", "signed"]);
    await sql`update kirei_staff.renewals set status = 'cancelled' where id = ${r.id}`;
    await log(m.id, "renew_cancel", { id: r.id });
    return {};
  },
};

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
    const m = await whoami(req);
    const b = await req.json().catch(() => bad("送信内容を読み取れませんでした"));
    const isAdminAct = Object.hasOwn(admin, b.action);
    if (isAdminAct && m.role !== "admin") throw new Err(403, "この操作はできません");
    const f = isAdminAct ? admin[b.action] : Object.hasOwn(actions, b.action) ? actions[b.action] : null;
    if (!f) throw new Err(404, "not found");
    return out(await f(m, b, req));
  } catch (e) {
    if (e instanceof Err) return out({ error: e.message }, e.status);
    console.error(e);
    return out({ error: "うまくいきませんでした。時間をおいてもう一度お試しください" }, 500);
  }
});

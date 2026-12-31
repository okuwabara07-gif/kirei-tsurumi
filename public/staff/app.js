(() => {
"use strict";
const FN = "https://fmpmgilgvvfezursmyic.supabase.co/functions/v1/", API = FN + "kirei-staff/api", API_R = FN + "kirei-staff-renew", API_AI = FN + "kirei-staff-read", API_C = FN + "kirei-staff-card", API_K = FN + "kirei-staff-auth", API_S = FN + "kirei-staff-shift";
const $ = (s) => document.querySelector(s);
const app = $("#app"), nav = $("#nav");
const qs = new URLSearchParams(location.search);
const st = qs.get("liff.state"); // LIFFの1回目の読み込みでは、指定ページがここに入る
const DEMO = qs.get("demo");
let page = qs.get("p") || (st && new URLSearchParams(st.replace(/^[^?]*\??/, "")).get("p")) || "home";
let token = "", H = null, A = null, R = null, C = null, K = null, RO = null, AI = [], cur = null, draft = {}, brush = "ok", tFrom = "10:00", tTo = "15:00";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const md = (d) => { const [, m, x] = d.slice(0, 10).split("-").map(Number); return `${m}月${x}日（${"日月火水木金土"[new Date(d.slice(0, 10) + "T00:00:00Z").getUTCDay()]}）`; };
const ts = (t) => new Date(t).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
const mon = (m) => `${+m.slice(5)}月`;
const ndays = (m) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate();
const wday = (m, d) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5) - 1, d)).getUTCDay();
const hm = (t) => t.replace(/^0/, "").replace(":00", "時").replace(/:(\d\d)$/, "時$1分");
let tt;
function toast(m, err) { const t = $("#toast"); t.textContent = m; t.className = "on" + (err ? " err" : ""); clearTimeout(tt); tt = setTimeout(() => (t.className = ""), err ? 6000 : 3000); }

async function api(action, body = {}) {
  if (DEMO) return demoApi(action, body);
  let r;
  try { r = await fetch(/^(a_)?s_/.test(action) ? API_S : /^(a_)?k_/.test(action) ? API_K : /^(a_)?c_/.test(action) ? API_C : /^(r_|a_r_|a_renew|a_contract)/.test(action) ? API_R : /^(read|list)$/.test(action) ? API_AI : API, { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { "x-staff-session": token } : {}) }, body: JSON.stringify({ action, ...body }) }); }
  catch { throw new Error("通信できませんでした。電波の良い場所でもう一度お試しください"); }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && token) { token = ""; boot(); }
  if (!r.ok) throw new Error(j.error || "うまくいきませんでした");
  return j;
}
// 押している間は二重に送れないようにする
async function run(btn, f) { if (btn) { if (btn.disabled) return; btn.disabled = true; } try { await f(); } catch (e) { toast(e.message, true); } finally { if (btn) btn.disabled = false; } }

// ── 鍵 ─────────────────────────────
// 店から届いたリンク（#k=…）を開いた端末だけに名前が出る。同じ端末では次から自動で開く
const mem = {}, box = { get: (k) => { try { return localStorage.getItem("ks_" + k); } catch { return mem[k] || null; } }, set: (k, v) => { mem[k] = v; try { v == null ? localStorage.removeItem("ks_" + k) : localStorage.setItem("ks_" + k, v); } catch {} } };
let names = [], pickd = null, setupCode = "", poll = 0;
const paint = (h) => { clearInterval(poll); nav.hidden = true; $("#lock").hidden = true; $(".shop").hidden = false; $("#who").textContent = ""; app.innerHTML = h; scrollTo(0, 0); };
const back = '<button class="wide" data-do="names">名前の一覧に戻る</button>';
const pwBox = (l, min) => `<label><span>${l}</span><input name="pw" type="password" minlength="${min}" maxlength="100" autocapitalize="off" autocomplete="off" required></label><label class="chk"><input type="checkbox" data-show>文字を見えるようにする</label><label class="chk"><input type="checkbox" name="keep" checked>この携帯では次から自動で開く</label><p></p>`;
const showPw = () => { const c = $("[data-show]"); if (c) c.onchange = () => ($("[name=pw]").type = c.checked ? "text" : "password"); };
async function opened(r) { if (r.device) box.set("device", r.device); box.set("claim", null); token = r.token; await enter(); linkLine().catch(() => {}); }
async function boot() {
  if (DEMO) { $("#demo").hidden = false; return DEMO === "first" ? lockNames() : enter(); }
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.get("k")) { box.set("k", h.get("k")); setupCode = h.get("setup") || ""; history.replaceState(null, "", location.pathname + location.search); }
  if (setupCode) return lockSetup();
  const d = box.get("device");
  if (d) { const r = await api("k_auto", { device: d }); if (r.state === "open") return opened(r); box.set("device", null); }
  if (box.get("claim")) return lockWait();
  if (!box.get("k")) return paint(`<h1>店から届いたリンクから開いてください</h1><p>はじめてのときは、店から送ったリンクが必要です。一度開くと、次からはこのページで開けます。</p><h2>画面の見本</h2><div class="pick"><button data-do="demo" data-k="first"><b>開き方</b><span>名前を選んでパスワード</span></button><button data-do="demo" data-k="new"><b>これから働く方の画面</b><span>入社の準備</span></button><button data-do="demo" data-k="1"><b>今働いている方の画面</b><span>シフト・写真・書類</span></button><button data-do="demo" data-k="admin"><b>店側の画面</b><span>確認と承認</span></button></div>`);
  await lockNames();
}
async function lockNames() {
  names = (await api("k_names", { k: box.get("k") })).names;
  paint(`<h1>自分の名前を選んでください</h1><div class="names">${names.map((n) => `<button data-do="name" data-id="${n.id}">${esc(n.name)}</button>`).join("")}</div><button class="wide" data-do="join">はじめての方（名前がない）</button><button class="quiet" data-do="admin">店側の方はこちら</button>`);
}
function lockPw() {
  const m = pickd, first = !m.admin && !m.set;
  paint(`<h1>${m.admin ? "店側の画面" : esc(m.name) + "さん"}</h1><p>${first ? "はじめてなので、パスワードを決めてください。3文字以上です。店が承認すると開けます。" : "パスワードを入れてください。"}</p><form class="box" id="lk">${pwBox(first ? "決めるパスワード（3文字以上）" : "パスワード", first ? 3 : 1)}<button class="main">${first ? "これで申請する" : "開く"}</button></form>${m.admin || first ? "" : '<button class="wide" data-do="forgot">パスワードを忘れた</button><p></p>'}${back}`);
  showPw(); form("#lk", async (_, d) => { if (first) return ask({ id: m.id }, d); await opened(await api("k_login", { k: box.get("k"), id: m.id, admin: !!m.admin, pw: d.get("pw"), keep: !!d.get("keep") })); });
}
async function ask(who, d) { const r = await api("k_request", { k: box.get("k"), ...who, pw: d.get("pw"), keep: !!d.get("keep") }); box.set("claim", r.claim); await lockWait(); }
async function lockWait() {
  const r = await api("k_claim", { claim: box.get("claim") });
  if (r.state === "open") return opened(r);
  if (r.state !== "pending") { box.set("claim", null); if (r.state === "denied") toast("承認されませんでした。店に連絡してください", true); return DEMO || box.get("k") ? lockNames() : boot(); }
  paint(`<h1>店の承認を待っています</h1><p>${esc(r.name)}さんの申請を受け付けました。店に、次の番号を伝えてください。</p><p class="big">${esc(r.code)}</p><p>承認されると、この画面が自動で開きます。閉じても大丈夫です。</p><button class="wide" data-do="recheck">いま確かめる</button><p></p><button class="quiet" data-do="unclaim">申請をやめて戻る</button>`);
  poll = setInterval(() => { if (document.visibilityState === "visible") api("k_claim", { claim: box.get("claim") }).then((x) => x.state !== "pending" && (clearInterval(poll), x.state === "open" ? opened(x) : lockWait())).catch(() => {}); }, 10000);
}
function lockSetup() {
  paint(`<h1>店側の画面の設定</h1><p>店側は全員の書類が見えるので、パスワードは<b>8文字以上</b>にしてください。</p><form class="box" id="ls">${pwBox("決めるパスワード（8文字以上）", 8)}<button class="main">決めて開く</button></form>`);
  showPw(); form("#ls", async (_, d) => { const r = await api("k_setup", { k: box.get("k"), code: setupCode, pw: d.get("pw"), keep: !!d.get("keep") }); setupCode = ""; await opened(r); });
}
function joinStep(kind) {
  if (!kind) return paint(`<h1>どちらですか</h1><p>選んだ方に必要なものだけが出ます。</p><div class="pick"><button data-do="kind" data-k="new"><b>これから働く</b><span>入社までに出すものを確認する</span></button><button data-do="kind" data-k="current"><b>今働いている</b><span>シフト・写真の報告・書類を使う</span></button></div>${back}`);
  paint(`<h1>お名前とパスワード</h1><p>${kind === "new" ? "これから働く方" : "今働いている方"}として申請します。店が承認すると開けます。</p><form class="box" id="reg"><label><span>お名前（フルネーム）</span><input name="name" maxlength="40" autocomplete="name" required></label>${pwBox("決めるパスワード（3文字以上）", 3)}<button class="main">申請する</button></form><button class="wide" data-do="join">選び直す</button>`);
  showPw(); form("#reg", (_, d) => ask({ name: d.get("name"), kind }, d));
}
// LINEの中で開いたときだけ、通知の送り先として結びつける（失敗しても使える）
async function linkLine() {
  if (DEMO || !/ Line\//.test(navigator.userAgent)) return;
  const c = await api("config"); if (!c.liff_id) return;
  await new Promise((ok, ng) => { const x = document.createElement("script"); x.src = "https://static.line-scdn.net/liff/edge/2/sdk.js"; x.onload = ok; x.onerror = ng; document.head.append(x); });
  await liff.init({ liffId: c.liff_id });
  if (liff.isLoggedIn() && liff.getIDToken()) await api("k_line_link", { id_token: liff.getIDToken() });
}
async function enter() { await load(); $("#lock").hidden = false; $(".shop").hidden = true; if (H.me.role === "admin" && page === "home") page = "a_home"; draw(); }
async function load() {
  [H, R, C, RO] = await Promise.all([api("home"), api("r_home"), api("c_home"), api("s_home")]);
  if (H.me.role === "admin") { const [a, r, c, k, o, ai] = await Promise.all([api("a_home"), api("a_r_home"), api("a_c_home"), api("a_k_req"), api("a_s_home"), api("list").catch(() => ({ readings: [] }))]); A = a; R = r; C = c; K = k; RO = o; AI = ai.readings; }
  $("#who").textContent = H.me.name + "さん"; }

// ── 画面の切り替え ───────────────────────
const isAdmin = () => H.me.role === "admin";
const isNew = () => !isAdmin() && H.me.kind === "new";
// タイムカード：今月分は確定シフトの最終出勤日から（未確定の月は25日から）、先月分は翌月10日まで案内する
const prevMon = (m) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5) - 2, 1)).toISOString().slice(0, 7);
const lastDay = (m) => Math.max(0, ...Object.keys(RO.rosters.find((x) => x.month === m)?.cells[H.me.id] || {}).map(Number)); // 確定シフトでの最終出勤日
const cardMonths = () => { const m = H.today.slice(0, 7), d = +H.today.slice(8), p = prevMon(m); return [d <= 10 && C.since <= p ? p : null, d >= (lastDay(m) || 25) ? m : null].filter((x) => x && !C.cards.some((c) => c.month === x)); };
const cardAsk = () => cardMonths().map((m) => `<div class="box"><h3>${mon(m)}のタイムカード</h3><p>${m === H.today.slice(0, 7) ? (lastDay(m) === +H.today.slice(8) ? "今日が今月最後の出勤です。表と裏を写真で送ってください。" : lastDay(m) ? "今月の出勤は終わりました。表と裏を写真で送ってください。" : "今月最後の出勤日に、表と裏を写真で送ってください。") : "まだ届いていません。表と裏を写真で送ってください。"}</p><button class="main" data-do="card" data-m="${m}">タイムカードを送る</button></div>`).join("");
// 下のメニューと、その中のタブ。[画面, 名前, 件数]
const groups = () => isAdmin() ? {
  a_home: ["今日", todoN()], a_shift: ["シフト", 0, ["a_shift", "希望"], ["a_roster", "確定シフト"]],
  a_report: ["届いた", newReports().length + newCards().length, ["a_report", "営業報告", newReports().length], ["a_card", "タイムカード", newCards().length], ["a_month", "月末チェック"]],
  a_docs: ["書類", signN() + paperN(), ["a_docs", "契約", signN()], ["a_papers", "届いた書類", paperN()], ["a_addpaper", "渡す・頼む"]],
  a_staff: ["スタッフ", 0, ["a_staff", "名簿"], ["a_notice", "お知らせ"], ["a_set", "設定"]],
} : isNew() ? {
  home: ["準備", steps().filter((x) => !x.done && !x.wait).length], shift: ["シフト", wishN(), ["roster", "みんなのシフト"], ["shift", "希望を出す", wishN()]], notice: ["お知らせ", unread()],
} : {
  home: ["ホーム", unread(), ["home", "やること"], ["notice", "お知らせ", unread()]], shift: ["シフト", wishN(), ["roster", "みんなのシフト"], ["shift", "希望を出す", wishN()]],
  report: ["写真", cardMonths().length, ["report", "営業報告"], ["card", "タイムカード", cardMonths().length]], docs: ["書類", todoDocs(), ["docs", "確認・提出", todoDocs()], ["receive", "受け取り方"]],
};
const wishN = () => openPeriods().filter((p) => !p.submitted_at).length;
const signN = () => R.renewals.filter((r) => ["signed", "talk"].includes(r.status)).length, paperN = () => A.docs.filter((d) => d.status === "submitted").length;
const todoN = () => A.members.filter((m) => m.status === "pending").length + K.requests.length + newReports().length + newCards().length + signN() + paperN();
const unread = () => H.notices.filter((n) => !n.read_at).length;
const openPeriods = () => H.periods.filter((p) => p.status === "open");
const todoRenew = () => R.renewals.filter((r) => r.status === "waiting");
const todoDocs = () => H.docs.filter((d) => d.status === "waiting").length + (isAdmin() ? 0 : todoRenew().length);
const soon = () => R.contracts.filter((c) => c.days_left != null && c.days_left <= 60 && !R.renewals.some((r) => r.member_id === c.id && ["waiting", "talk", "signed"].includes(r.status)));
function draw() {
  const G = groups(), own = (p) => Object.keys(G).find((g) => g === p || G[g].slice(2).some((t) => t[0] === p));
  if (isAdmin() && !own(page) && own("a_" + page)) page = "a_" + page;
  if (!own(page)) page = Object.keys(G)[0];
  const g = own(page), first = (k) => k === "shift" && RO.rosters.length && !wishN() ? "roster" : k; // 出す希望がなければ、確定した表を先に開く
  nav.hidden = false;
  nav.innerHTML = Object.entries(G).map(([k, [l, n]]) => `<button data-go="${first(k)}" ${k === g ? 'aria-current="page"' : ""}>${ico(k.replace("a_", ""))}${l}${n ? `<em>${n}</em>` : ""}</button>`).join("");
  const T = cur ? [] : G[g].slice(2), bar = T.length ? `<div class="tabs" role="navigation">${T.map(([k, l, n]) => `<button data-go="${k}" ${k === page ? 'aria-current="page"' : ""}>${l}${n ? `<em>${n}</em>` : ""}</button>`).join("")}</div>` : "";
  const v = cur ? cur.view : page;
  app.innerHTML = bar + views[v]();
  after[v]?.();
  if (/^(a_)?home$/.test(v)) app.querySelectorAll(".box h3").forEach((h) => { const t = h.textContent, k = /報告|タイムカード/.test(t) ? "report" : /シフト|出勤/.test(t) ? "shift" : /書類|契約|準備/.test(t) ? "docs" : ""; if (k && !h.querySelector("svg")) h.insertAdjacentHTML("afterbegin", ico(k)); });
}
const ICO = { home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z", shift: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4", report: "M3 8h4l2-3h6l2 3h4v11H3zM15.4 13a3.4 3.4 0 1 1-6.8 0 3.4 3.4 0 0 1 6.8 0z", docs: "M6 3h9l4 4v14H6zM9 11h7M9 15h7", notice: "M4 5h16v11h-8l-4 4v-4H4zM8 9h8M8 12h5", staff: "M15.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zM5 20c.6-4 3.4-6 7-6s6.400 2 7 6" };
const ico = (k) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICO[k]}"/></svg>`;
// ── 確定シフト ──
const SH = { A: [10, 18, 7.25], B: [10, 17, 6.5], C: [10, 16, 5.75], D: [10, 15, 4.75], E: [10, 14, 4], F: [10, 13, 3] };
const shl = (c) => `${SH[c][0]}–${SH[c][1]}`, wd = (m, d) => "日月火水木金土"[wday(m, d)], hhmm = (h) => `${Math.floor(h)}:${String(Math.round(h % 1 * 60)).padStart(2, "0")}`;
const daysOf = (m) => Array.from({ length: ndays(m) }, (_, i) => i + 1), sumOf = (c) => { const v = Object.values(c || {}); return `${v.length}日・${hhmm(v.reduce((a, x) => a + SH[x][2], 0))}`; };
const short = (list) => { const f = list.map((x) => x.name.split(/[\s　]/)[0]); return (x) => new Set(f).size === f.length ? esc(x.name.split(/[\s　]/)[0]) : esc(x.name).replace(/[\s　]/, "<br>"); };
const nextWork = () => { for (const r of RO.rosters) for (const d of daysOf(r.month)) { const x = `${r.month}-${String(d).padStart(2, "0")}`, c = r.cells[H.me.id]?.[d]; if (x >= H.today && c) return { on: x, c }; } };
let monC = "", rosM = "", ED = null, code = "C";
const aiOf = (id) => AI.find((x) => x.id === id);
const yen = (n) => n.toLocaleString("ja-JP") + "円";
function reading(id) {
  const x = aiOf(id), v = x?.reading, again = (l) => (x?.read_count ?? 0) < 5 ? `<button data-do="reread" data-id="${id}">${l}</button>` : "";
  if (x?.read_status === "running") return `<p class="sub">写真を読み取っています。少し待ってから開き直してください。</p>${again("3分たっても終わらないとき")}<p></p>`;
  if (!v) return `<p class="sub">${x?.read_status === "failed" ? "自動で読み取れませんでした。" : "まだ読み取っていません。"}</p>${again("写真を読み取る")}<p></p>`;
  const n = (k, t) => `<tr><th>${k}</th><td>${t}</td></tr>`;
  return `${v.alerts.length ? `<div class="alert"><b>確認してください</b>${v.alerts.map((a) => `<p>${esc(a)}</p>`).join("")}</div>` : `<p><span class="tag t-ok">${v.receipts_sum != null ? "半券と合っています" : "半券は読み取れていません"}</span></p>`}
<table class="num"><tbody>${n("入客", v.visitors == null ? "−" : v.visitors + "名")}${n("券売機", yen(v.sums.ticket))}${n("その他払い", yen(v.sums.other))}${n("売上（ポイント払いを除く）", yen(v.sums.all))}${v.staff.length ? n("担当", v.staff.map((s) => `${esc(s.name)} ${s.count}`).join("・")) : ""}${v.reservations != null ? n("予約表", v.reservations + "件") : ""}${v.safe_100 != null || v.safe_500 != null ? n("金庫", `100円玉 ${yen(v.safe_100 ?? 0)}・500円玉 ${yen(v.safe_500 ?? 0)}`) : ""}${v.refund ? n("ポイント返金", yen(v.refund)) : ""}${v.opened.length ? n("開封", v.opened.map(esc).join("、")) : ""}</tbody></table>
<p class="sub">自動読み取りの参考値です。違うときは写真を正としてください。${v.unclear.length ? `読みにくい箇所：${v.unclear.map(esc).join("、")}` : ""}</p>${again("読み取り直す")}<p></p>`;
}
const newCards = () => C.cards.filter((c) => !c.seen_at);
const newReports = () => A.reports.filter((r) => !r.seen_at);
const go = (p) => { cur = null; page = p; draw(); scrollTo(0, 0); };
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-go],[data-do]");
  if (!b) return;
  if (b.dataset.go) return go(b.dataset.go);
  const f = acts[b.dataset.do];
  if (f) run(b, () => f(b.dataset, b));
});
const reload = async (msg) => { await load(); draw(); if (msg) toast(msg); };

const DOC = { waiting: ["未完了", "t-ng"], submitted: ["店が確認中", "t-tm"], done: ["完了", "t-ok"] };
const RST = { waiting: ["署名をお願いします", "t-ng"], talk: ["相談中", "t-tm"], signed: ["店が確認中", "t-tm"], done: ["更新済み", "t-ok"] };
const ymd = (d) => { const [y, m, x] = d.split("-").map(Number); return `${y}年${m}月${x}日`; };
const WAY = { give: "店から渡す", upload: "写真で提出", post: "原本を郵送" };
const mark = (v) => !v ? "" : v.k === "ok" ? "<i>○</i>" : v.k === "off" ? "<i>休</i>" : `<i class="s">${v.from.replace(":00", "").replace(/^0/, "")}〜<br>${v.to.replace(":00", "").replace(/^0/, "")}${v.to.endsWith(":00") ? "時" : ""}</i>`;

const docBody = (d) => `${d.due_on && d.status === "waiting" ? `<p>期限：${md(d.due_on)}</p>` : ""}${d.note ? `<p class="pre">${esc(d.note)}</p>` : ""}
${d.file_name ? `<p><button class="wide" data-do="open" data-a="doc_file" data-id="${d.id}">${d.way === "give" ? "開いて読む・保存する" : "出した書類を見る"}</button></p>` : ""}
${d.way === "give" && d.status !== "done" ? `<button class="main" data-do="ack" data-id="${d.id}">内容を確認しました</button>` : ""}
${d.way === "upload" && d.status !== "done" ? `<label class="file">${d.status === "submitted" ? "撮り直して出す" : "写真を撮る・選ぶ"}<input type="file" accept="image/*,application/pdf" data-up="${d.id}"></label>` : ""}
${d.way === "post" && d.status === "waiting" ? `<p>お渡しした返信用封筒で原本を送ってください。写真では受け取りません。</p><button class="main" data-do="posted" data-id="${d.id}">封筒で送りました</button>` : ""}`;
const steps = () => [
  { title: "契約書の受け取り方を選ぶ", done: !!H.me.e_delivery, html: `<p>雇用契約書と労働条件通知書を、このページで受け取るか、紙で受け取るかを選んでください。どちらでも不利になることはなく、あとから変えられます。</p>${H.me.e_delivery ? `<p>いまの希望：<b>${H.me.e_delivery === "yes" ? "このページで受け取る" : "紙で受け取る"}</b></p>` : ""}<div class="row"><button data-do="consent" data-v="yes" ${H.me.e_delivery === "yes" ? "disabled" : ""}>ここで受け取る</button><button data-do="consent" data-v="no" ${H.me.e_delivery === "no" ? "disabled" : ""}>紙で受け取る</button></div>` },
  ...H.docs.map((d) => ({ title: d.title, done: d.status === "done", wait: d.status === "submitted", html: docBody(d) })),
];

const views = {
  home() {
    if (isNew()) return views.prep();
    const nw = nextWork();
    const ps = openPeriods().filter((p) => !p.submitted_at), n = unread(), d = todoDocs() - todoRenew().length;
    const todo = [
      cardAsk(),
      ...ps.map((p) => `<div class="box"><h3>${mon(p.month)}のシフト希望</h3><p>締切：${md(p.deadline)}</p><button class="main" data-go="shift">シフト希望を出す</button></div>`),
      ...todoRenew().map((x) => `<div class="box"><h3>契約の更新</h3><p>期限：${md(x.due_on)}</p>${x.way === "screen" ? `<button class="main" data-do="renew" data-id="${x.id}">読んで署名する</button>` : `<button class="wide" data-go="docs">案内を見る</button>`}</div>`),
      d ? `<div class="box"><h3>確認・提出する書類 ${d}件</h3><button class="wide" data-go="docs">書類を開く</button></div>` : "",
    ].join("");
    return `${nw ? `<div class="box"><h3>${nw.on === H.today ? "今日の出勤" : "次の出勤"}</h3><p><b>${nw.on === H.today ? "" : md(nw.on) + "　"}${SH[nw.c][0]}:00〜${SH[nw.c][1]}:00</b></p><button class="wide" data-go="roster">みんなのシフトを見る</button></div>` : ""}<div class="box"><h3>今日の営業報告</h3>${H.reports.some((r) => r.report_on === H.today) ? '<p><span class="tag t-ok">送りました</span></p><button class="wide" data-go="report">追加で送る</button>' : '<button class="main" data-go="report">写真で報告する</button>'}</div>${todo ? `<h2>お願いしたいこと</h2>${todo}` : ""}${n ? `<div class="box"><h3>まだ読んでいないお知らせ ${n}件</h3><button class="wide" data-go="notice">お知らせを見る</button></div>` : ""}<p class="sub">相談や急ぎの連絡は、LINEのトーク画面からメッセージを送ってください。</p>`;
  },
  // これから働く人：出すものを上から順に1つずつ
  prep() {
    const S = steps(), ok = S.filter((x) => x.done).length, first = S.findIndex((x) => !x.done && !x.wait), yet = openPeriods().filter((p) => !p.submitted_at);
    return `<h1>${first < 0 ? "出すものは、すべて終わりました" : "入社の準備"}</h1><p>${first < 0 ? "店が確認しています。確認が済むと、いつもの画面に切り替わります。" : "上から順に進めてください。途中でやめても大丈夫です。"}</p><p><b>${S.length}つのうち${ok}つ完了</b></p><div class="bar"><i style="width:${S.length ? ok / S.length * 100 : 0}%"></i></div>
${S.map((x, i) => `<details class="box step" ${i === first ? "open" : ""}><summary><span class="no ${x.done ? "on" : ""}">${x.done ? "✓" : i + 1}</span><b>${esc(x.title)}</b>${x.wait ? '<span class="tag t-tm">店が確認中</span>' : ""}</summary>${x.html}</details>`).join("")}
${yet.map((p) => `<h2>シフト</h2><div class="box"><h3>${mon(p.month)}のシフト希望</h3><p>締切：${md(p.deadline)}</p><button class="wide" data-go="shift">シフト希望を出す</button></div>`).join("")}<p class="sub">わからないことは、LINEのトーク画面からメッセージを送ってください。</p>`;
  },
  card() {
    const now = H.today.slice(0, 7), pv = prevMon(now), ms = C.since <= pv ? [now, pv] : [now]; if (!ms.includes(cardM)) cardM = cardMonths()[0] || now;
    const had = C.cards.find((c) => c.month === cardM);
    return `<p>月の最後の出勤日に、タイムカードの<b>表と裏</b>を1枚ずつ撮って送ってください。</p>
<form class="box" id="fk">${ms.length > 1 ? `<label><span>何月分ですか</span><select id="km">${ms.map((m) => `<option value="${m}" ${m === cardM ? "selected" : ""}>${mon(m)}分</option>`).join("")}</select></label>` : `<p><b>${mon(cardM)}分</b></p>`}${had ? `<p><span class="tag t-ok">送りました</span> ${ts(had.sent_at)}<br><span class="sub">間違えたときは、撮り直して送ると新しい方に替わります。</span></p>` : ""}
<div class="two">${[["front", "表"], ["back", "裏"]].map(([k, l]) => `<figure><figcaption>${l}</figcaption><div class="slot" id="s-${k}">まだです</div><label class="file"><span>${l}を撮る</span><input type="file" accept="image/*" data-side="${k}"></label></figure>`).join("")}</div><button class="main" disabled>表と裏を撮ると送れます</button></form>
<h2>送ったタイムカード</h2>${C.cards.map((c) => `<div class="box head"><b>${mon(c.month)}分</b><span class="sub">${ts(c.sent_at)}</span></div>`).join("") || "<p>まだありません。</p>"}`;
  },
  shift() {
    if (!H.periods.length) return `<p>受付中の月はありません。受付が始まるとお知らせが届きます。</p>`;
    draft.month ||= (openPeriods().find((p) => !p.submitted_at) || openPeriods()[0] || H.periods.at(-1)).month;
    const p = H.periods.find((x) => x.month === draft.month) || H.periods.at(-1), m = p.month, open = p.status === "open";
    if (draft.of !== m) draft = { month: m, of: m, days: structuredClone(p.days || {}), want: p.want_days ?? "", note: p.wish_note || "" };
    const n = ndays(m), left = Array.from({ length: n }, (_, i) => i + 1).filter((d) => !draft.days[d]).length;
    const cells = "日月火水木金土".split("").map((w, i) => `<span class="w ${i ? (i === 6 ? "sat" : "") : "sun"}">${w}</span>`).join("") + "<span></span>".repeat(wday(m, 1)) +
      Array.from({ length: n }, (_, i) => { const d = i + 1, v = draft.days[d], w = wday(m, d); return `<button data-do="day" data-d="${d}" class="${v?.k || ""} ${w === 0 ? "sun" : w === 6 ? "sat" : ""}" ${open ? "" : "disabled"} aria-label="${d}日 ${!v ? "未入力" : v.k === "ok" ? "出られる" : v.k === "off" ? "休み" : v.from + "から" + v.to}"><b>${d}</b>${mark(v)}</button>`; }).join("");
    const opts = (sel) => Array.from({ length: 17 }, (_, i) => { const x = `${String(10 + (i >> 1)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`; return `<option ${x === sel ? "selected" : ""}>${x}</option>`; }).join("");
    return `<h2>${mon(m)}のシフト希望</h2>
${H.periods.length > 1 ? `<div class="row">${H.periods.map((x) => `<button data-do="month" data-m="${x.month}" ${x.month === m ? "disabled" : ""}>${mon(x.month)}</button>`).join("")}</div>` : ""}
<p>${open ? `締切：<b>${md(p.deadline)}</b>` : "受付は終わりました。変更は店に連絡してください。"}</p>
${p.submitted_at ? `<p><span class="tag t-ok">提出済み</span> ${ts(p.submitted_at)}${open ? "　締切までは直せます" : ""}</p>` : ""}${p.note ? `<p class="box pre">${esc(p.note)}</p>` : ""}
${open ? `<div class="brush"><p class="sub">どれかを選んでから、日にちを押してください。</p><div class="row">${[["ok", "○ 出られる"], ["off", "休み"], ["time", "時間指定"]].map(([k, l]) => `<button data-do="brush" data-k="${k}" aria-pressed="${brush === k}">${l}</button>`).join("")}</div>
${brush === "time" ? `<div class="row" style="margin-top:8px"><label><span>何時から</span><select id="tf">${opts(tFrom)}</select></label><label><span>何時まで</span><select id="tt">${opts(tTo)}</select></label></div>` : ""}</div>` : ""}
<div class="cal">${cells}</div>
${open ? `${left ? `<p>まだ${left}日が空いています。</p><div class="row"><button data-do="fill" data-k="ok">残りは全部○</button><button data-do="fill" data-k="off">残りは全部休み</button></div>` : ""}
<div style="height:16px"></div><label><span>月に何日入りたいですか（なくても可）</span><input id="want" type="number" inputmode="numeric" min="0" max="31" value="${esc(draft.want)}"></label>
<label><span>連絡（なくても可）</span><textarea id="note" maxlength="500">${esc(draft.note)}</textarea></label>
<button class="main" data-do="submit" ${left ? "disabled" : ""}>${left ? `あと${left}日を入れると出せます` : p.submitted_at ? "直した内容で出す" : "この内容で出す"}</button>` : ""}`;
  },
  roster() {
    const now = H.today.slice(0, 7), rs = RO.rosters, x = rs.find((r) => r.month === rosM) || rs.find((r) => r.month === now) || rs[0], top = ``;
    if (!x) return `${top}<p>確定したシフトはまだありません。確定すると、ここに全員分が出ます。</p>`;
    const m = x.month, me = H.me.id, ppl = RO.names.filter((n) => x.cells[n.id]).sort((a, b) => (b.id === me) - (a.id === me)), nm = short(ppl);
    return `${top}${rs.length > 1 ? `<div class="row">${rs.map((r) => `<button data-do="rosm" data-m="${r.month}" class="${r.month === m ? "sel" : ""}" aria-pressed="${r.month === m}">${mon(r.month)}</button>`).join("")}</div>` : ""}
<h2>${mon(m)}のシフト <span class="tag t-ok">確定</span></h2>${x.cells[me] ? `<p>あなたの出勤：<b>${sumOf(x.cells[me])}</b></p>` : ""}
<div class="scroll"><table class="ros"><thead><tr><th>日</th>${ppl.map((n) => `<th class="${n.id === me ? "me" : ""}">${nm(n)}</th>`).join("")}</tr></thead><tbody>${daysOf(m).map((d) => { const w = wday(m, d), h = `<th class="${w === 0 ? "sun" : w === 6 ? "sat" : ""}"><b>${d}</b> ${wd(m, d)}</th>`; return x.closed.includes(d) ? `<tr class="cl">${h}<td colspan="${ppl.length}">定休日</td></tr>` : `<tr class="${m === now && d === +H.today.slice(8) ? "now" : ""}">${h}${ppl.map((n) => `<td class="${n.id === me ? "me" : ""}">${x.cells[n.id][d] ? shl(x.cells[n.id][d]) : ""}</td>`).join("")}</tr>`; }).join("")}</tbody></table></div><p></p><p class="sub">数字は時間です（10–16 は10時から16時）。${ts(x.published_at)}に更新。変わってほしい日があるときは、店に連絡してください。</p>`;
  },
  notice() {
    return (H.notices.map((n) => `<details class="box" data-n="${n.id}"><summary><span>${n.read_at ? "" : '<span class="tag t-ng">未読</span> '}${n.kind === "shift" ? '<span class="tag t-ok">シフト</span> ' : ""}${esc(n.title)}</span></summary><p class="sub">${ts(n.created_at)}</p><p class="pre">${esc(n.body)}</p>${n.kind === "shift" && RO.rosters.length ? '<button class="main" data-go="roster">みんなのシフトを見る</button><p></p>' : ""}${n.file_name ? `<button class="wide" data-do="open" data-a="notice_file" data-id="${n.id}">${esc(n.file_name)}を開く</button>` : ""}</details>`).join("") || `<p>まだお知らせはありません。</p>`);
  },
  docs() {
    const c = H.me.e_delivery;
    const up = (x) => `<label class="file">紙に書いて、写真で出す<input type="file" accept="image/jpeg,image/png,application/pdf" data-rup="${x.id}"></label>`;
    const rs = R.renewals.map((x) => `<div class="box"><div class="head"><h3>契約更新書</h3><span class="tag ${RST[x.status][1]}">${RST[x.status][0]}</span></div><p>${ymd(x.start_on)}〜${ymd(x.end_on)}（1年）</p>
${x.status === "waiting" ? `<p>期限：${md(x.due_on)}</p>` : ""}${x.status === "talk" ? "<p>相談の希望を店に伝えました。LINEのトークで内容を送ってください。話がまとまったら署名できます。</p>" : ""}
${["waiting", "talk"].includes(x.status) ? (x.way === "screen" ? `<button class="main" data-do="renew" data-id="${x.id}">読んで署名する</button><p></p>${up(x)}` : `<p>店から紙でお渡しします。署名したら、写真で出すか、返信用封筒で送ってください。</p>${up(x)}`) : ""}
${x.has_file ? `<p></p><button class="wide" data-do="open" data-a="r_file" data-id="${x.id}">${x.status === "done" ? "控えを開く・保存する" : "PDFで開く・保存する"}</button>` : ""}</div>`).join("");
    return `${c ? "" : '<div class="box"><h3>契約書の受け取り方</h3><p>まだ選んでいません。</p><button class="main" data-go="receive">選ぶ</button></div>'}${rs}` +
    (H.docs.map((d) => `<div class="box"><div class="head"><h3>${esc(d.title)}</h3><span class="tag ${DOC[d.status][1]}">${DOC[d.status][0]}</span></div>${docBody(d)}</div>`).join("") || `<p>いま確認する書類はありません。</p>`);
  },
  receive() {
    const c = H.me.e_delivery;
    return `<div class="box"><h3>契約書の受け取り方</h3><p>雇用契約書と労働条件通知書を、このページで受け取ることを希望しますか。希望しない場合は紙で渡します。どちらでも不利になることはなく、あとから変えられます。</p>
${c ? `<p>いまの希望：<b>${c === "yes" ? "このページで受け取る" : "紙で受け取る"}</b></p>` : ""}<div class="row"><button data-do="consent" data-v="yes" ${c === "yes" ? "disabled" : ""}>ここで受け取る</button><button data-do="consent" data-v="no" ${c === "no" ? "disabled" : ""}>紙で受け取る</button></div></div>`;
  },
  report() {
    return `${H.reports.some((r) => r.report_on === H.today) ? cardAsk() : ""}<p>入客表・予約表・金庫管理表の写真を選んで送ってください。まとめて選べます。</p><form class="box" id="fr"><label><span>営業日</span><input type="date" name="report_on" value="${H.today}" max="${H.today}" required></label>
<label class="file">写真を選ぶ・撮る<input type="file" id="rp" accept="image/*" multiple></label><div class="thumbs" id="th"></div><p></p><label><span>連絡（なくても可）</span><textarea name="note" maxlength="1000" placeholder="開封した商品、足りない材料など"></textarea></label><button class="main" disabled>写真を選ぶと送れます</button></form>
<h2>送った報告</h2>${H.reports.map((r) => `<div class="box"><div class="head"><h3>${md(r.report_on)}</h3><span class="tag t-ok">写真${r.n}枚</span></div><p class="sub">${ts(r.sent_at)}に送信</p>${r.note ? `<p class="pre">${esc(r.note)}</p>` : ""}</div>`).join("") || "<p>まだありません。</p>"}`;
  },
  sign() {
    const x = R.renewals.find((r) => r.id === cur.id);
    return `<h1>契約更新書</h1><p>最後まで読んでから、下に署名してください。</p>${Renew.doc(x.body)}<div class="box">${Renew.padHtml("お名前（フルネーム）を指で書いてください")}<p class="sub">今日の日付が一緒に記録されます。</p><button class="main" data-do="rsign">この内容に合意して送る</button></div>
<div class="box"><h3>気になる点があるとき</h3><p>署名の前に相談できます。相談しても不利になることはありません。</p><button class="wide" data-do="rtalk">署名せずに相談する</button></div><button class="wide" data-go="docs">戻る</button>`;
  },
  // ── 店側 ──
  a_report() {
    const ym = A.today.slice(0, 7), ok = [...new Map(A.reports.filter((r) => r.report_on.startsWith(ym) && aiOf(r.id)?.reading?.visitors != null).map((r) => [r.report_on, aiOf(r.id).reading])).values()], tot = (f) => ok.reduce((a, x) => a + f(x), 0);
    return `${ok.length ? `<div class="box"><h3>${mon(ym)}の合計（読み取れた${ok.length}日分）</h3><p>入客 <b>${tot((x) => x.visitors)}名</b>　売上 <b>${yen(tot((x) => x.sums.all))}</b></p><p class="sub">自動読み取りの参考値です。ポイント払いの分は含みません。</p></div>` : ""}${A.reports.map((r) => `<div class="box"><div class="head"><h3>${md(r.report_on)}</h3>${r.seen_at ? `<span class="tag t-no">確認済み</span>` : `<span class="tag t-ng">未確認</span>`}</div><p class="sub">${esc(nameOf(r.member_id))}さん　${ts(r.sent_at)}　写真${r.n}枚</p>${r.note ? `<p class="pre">${esc(r.note)}</p>` : ""}${reading(r.id)}<div class="photos"></div><div class="row fit"><button data-do="ropen" data-id="${r.id}">写真を見る</button><button data-do="rdel" data-id="${r.id}">削除</button></div></div>`).join("") || "<p>まだ届いていません。</p>"}`;
  },
  a_card() {
    const now = A.today.slice(0, 7), ms = [...new Set([now, prevMon(now), ...C.cards.map((c) => c.month)])].sort().reverse(); if (!ms.includes(cardA)) cardA = +A.today.slice(8) <= 10 ? prevMon(now) : now;
    const cs = C.cards.filter((c) => c.month === cardA), staff = activeStaff(), miss = staff.filter((s) => s.kind !== "new" && !cs.some((c) => c.member_id === s.id)), ids = [...new Set([...cs.map((c) => c.member_id), ...miss.map((s) => s.id)])];
    return `<label><span>何月分</span><select id="ka">${ms.map((m) => `<option value="${m}" ${m === cardA ? "selected" : ""}>${m.slice(0, 4)}年${mon(m)}分</option>`).join("")}</select></label>
<p>届いた人 <b>${cs.length}人</b>　まだの人 <b>${miss.length}人</b></p>${miss.length && (cardA === now || cardA === prevMon(now)) ? `<p><button class="wide" data-do="kremind" data-m="${cardA}" data-c="${miss.length}">まだの${miss.length}人にLINEで知らせる</button></p>` : ""}
${ids.map((id) => { const c = cs.find((x) => x.member_id === id); return `<div class="box"><div class="head"><h3>${esc(nameOf(id))}さん</h3>${!c ? '<span class="tag t-ng">まだ</span>' : c.seen_at ? '<span class="tag t-no">確認済み</span>' : '<span class="tag t-tm">届きました</span>'}</div>${c ? `<p class="sub">${ts(c.sent_at)}</p><div class="photos"></div><button class="wide" data-do="kopen" data-id="${c.id}">表と裏を見る</button>` : ""}</div>`; }).join("") || "<p>スタッフがまだいません。</p>"}`;
  },
  a_sign() {
    const n = nameOf(cur.member_id);
    return `<h1>${esc(n)}さんの契約更新書</h1><p>${cur.way === "screen" ? "この内容がスタッフの画面に出ます。" : `${esc(n)}さんはLINEでの受け取りを希望していないので、紙で渡します。送ったあとにPDFを印刷してください。`}今の契約と違う点がないか確かめてください。</p>${Renew.doc(cur.body)}<div class="box">${Renew.padHtml("会社の代表として署名してください")}<label class="chk"><input type="checkbox" id="rn" checked>LINEで知らせる</label><p></p><button class="main" data-do="rsend">署名して送る</button></div><button class="wide" data-go="a_docs">やめる</button>`;
  },
  // 今日やることだけ。名簿・リンク・設定は「スタッフ」へ
  a_home() {
    const pend = A.members.filter((m) => m.status === "pending"), staff = activeStaff(), p = A.periods.find((x) => x.status === "open"), miss = p ? staff.filter((s) => !wish(s.id, p.month)) : [];
    const t = RO.rosters.find((x) => x.live && x.month === A.today.slice(0, 7)), d0 = +A.today.slice(8), on = t ? staff.filter((s) => t.cells[s.id]?.[d0]) : [], sv = C.saver, mm = monthMiss();
    const go1 = (h, b, l, to) => `<div class="box"><h3>${h}</h3>${b ? `<p>${b}</p>` : ""}<button class="main" data-go="${to}">${l}</button></div>`;
    const todo = `${reqBox()}${pend.map((m) => `<div class="box"><h3>登録の申請</h3><p><b>${esc(m.name)}さん</b>（${ts(m.created_at)}）<br>本人の選択：${m.kind === "new" ? "これから働く" : "今働いている"}</p><p class="sub">「新しい人」にすると、履歴書・免許証・診断書のお願いが自動で並びます。</p><div class="row"><button data-do="member" data-id="${m.id}" data-s="active" data-n="1" data-k="new">新しい人として承認</button><button data-do="member" data-id="${m.id}" data-s="active" data-n="1" data-k="current">今いる人として承認</button></div><p></p><button class="wide" data-do="member" data-id="${m.id}" data-s="stopped">断る</button></div>`).join("")}
${newReports().length ? go1(`営業報告が${newReports().length}件届いています`, newReports().slice(0, 3).map((r) => md(r.report_on)).join("、"), "報告を見る", "a_report") : ""}${newCards().length ? go1(`タイムカードが${newCards().length}件届いています`, newCards().map((c) => esc(nameOf(c.member_id)) + "さん").join("、"), "タイムカードを見る", "a_card") : ""}
${paperN() ? go1(`確認する書類が${paperN()}件あります`, A.docs.filter((d) => d.status === "submitted").map((d) => `${esc(nameOf(d.member_id))}さん（${esc(d.title)}）`).join("、"), "書類を確認する", "a_papers") : ""}${signN() ? go1(`契約の署名・相談が${signN()}件あります`, "", "契約を確認する", "a_docs") : ""}
${freshBox()}${mm.n ? go1(`${mon(mm.m)}の月末チェック　残り${mm.n}件`, "タイムカードなど、まだのものがあります。", "表で見る", "a_month") : ""}
${miss.length ? `<div class="box"><h3>${mon(p.month)}のシフト希望　未提出${miss.length}人</h3><p>${miss.map((s) => esc(s.name)).join("、")}（締切 ${md(p.deadline)}）</p>${A.line.connected ? `<button class="main" data-do="remind" data-m="${p.month}" data-c="${miss.length}">LINEで催促する</button>` : '<button class="wide" data-go="a_shift">希望を見る</button>'}</div>` : ""}
${soon().map((c) => `<div class="box"><h3>${esc(nameOf(c.id))}さんの契約更新</h3><p>${ymd(c.contract_end)}に終わります（${c.days_left < 0 ? "<b>期限を過ぎています</b>" : `あと${c.days_left}日`}）。${c.days_left <= 30 ? "更新しない場合の30日前の連絡期限も過ぎています。" : ""}</p><button class="main" data-go="a_docs">更新書を作る</button></div>`).join("")}${sv.paired && (sv.note || (sv.last_seen_at && Date.now() - Date.parse(sv.last_seen_at) > 3 * 3600e3)) ? go1("Mac miniへの保存が止まっています", "", "状態を見る", "a_set") : ""}`.trim();
    return `<div class="box day"><b>${md(A.today)}</b><span>${t ? (t.closed.includes(d0) ? "定休日" : on.length ? on.map((s) => `${esc(s.name)} ${shl(t.cells[s.id][d0])}`).join("<br>") : "出勤の予定はありません") : "シフトは未確定です"}</span></div><h1>${todo ? "今日やること" : "今日やることは、ありません"}</h1>${todo || "<p>届いたものがあると、ここに出ます。</p>"}`;
  },
  a_staff() {
    return `<h2>名簿</h2>${A.members.filter((m) => m.status !== "pending").map((m) => `<div class="box"><div class="head"><h3>${esc(m.name)}</h3><span class="tag ${m.status === "active" ? "t-ok" : "t-no"}">${m.role === "admin" ? "管理者" : m.status === "active" ? "利用中" : "停止中"}</span></div>${m.role === "admin" ? "" : `<p class="sub">${m.kind === "new" ? "入社の準備中" : "今いる人"}　パスワード：${K.set.includes(m.id) ? "設定済み" : "まだ"}<br>契約書の受け取り：${m.e_delivery === "yes" ? "LINE" : m.e_delivery === "no" ? "紙" : "未回答"}</p><button data-do="member" data-id="${m.id}" data-s="${m.status === "active" ? "stopped" : "active"}">${m.status === "active" ? "利用を止める" : "再開する"}</button>`}</div>`).join("")}${linkBox()}`;
  },
  // 誰の何がまだかを1枚で見る
  a_month() {
    const m = checkMonth(), st = activeStaff(), y = '<td class="ok">✓</td>', no = (t = "まだ") => `<td class="ng">${t}</td>`, nx = A.periods.find((x) => x.month > m), now = A.today.slice(0, 7), ms = [now, prevMon(now)], miss = st.filter((s) => s.kind !== "new" && cardState(s, m) === "miss");
    return `<label><span>何月</span><select id="mc">${ms.map((x) => `<option value="${x}" ${x === m ? "selected" : ""}>${x.slice(0, 4)}年${mon(x)}</option>`).join("")}</select></label>
<div class="scroll"><table class="ros chk2"><thead><tr><th>名前</th><th>最終<br>出勤</th><th>タイム<br>カード</th><th>${nx ? mon(nx.month) : "次の月"}の<br>希望</th><th>出す<br>書類</th><th>契約<br>残り</th></tr></thead><tbody>${st.map((s) => { const l = lastOf(s.id, m), c = cardState(s, m), ds = A.docs.filter((d) => d.member_id === s.id && d.status === "waiting").length, k = R.contracts.find((x) => x.id === s.id)?.days_left; return `<tr><th>${esc(s.name)}</th><td>${l ? l + "日" : "−"}</td>${c === "ok" ? y : c === "miss" ? no() : `<td>${s.kind === "new" ? "−" : "これから"}</td>`}${!nx ? "<td>−</td>" : wish(s.id, nx.month) ? y : no()}${ds ? no(ds + "件") : y}${k == null ? no("未登録") : k <= 60 ? no(k < 0 ? "切れ" : `${k}日`) : y}</tr>`; }).join("")}</tbody></table></div><p></p>
<p class="sub">タイムカードは、確定シフトの最終出勤日から「まだ」になります。シフトが未確定の月は25日からです。</p>${miss.length ? `<button class="main" data-do="kremind" data-m="${m}" data-c="${miss.length}">タイムカードがまだの${miss.length}人にLINEで知らせる</button>` : ""}`;
  },
  a_roster() {
    const now = A.today.slice(0, 7), nx = new Date(Date.UTC(+now.slice(0, 4), +now.slice(5), 1)).toISOString().slice(0, 7), ms = [...new Set([nx, now, ...RO.rosters.map((r) => r.month), ...A.periods.map((p) => p.month)])].sort().reverse().slice(0, 8);
    if (!ED) { const m = ms.includes(rosM) ? rosM : nx, x = RO.rosters.find((r) => r.month === m); ED = { month: m, cells: structuredClone(x?.cells || {}), closed: [...(x?.closed || [])], live: !!x?.live, dirty: false, diff: !!x?.live && x.dirty, at: x?.published_at }; }
    const m = ED.month, staff = [...activeStaff(), ...RO.names.filter((n) => ED.cells[n.id] && !activeStaff().some((s) => s.id === n.id))], nm = short(staff), chk = rosCheck(staff);
    return `<label><span>何月</span><select id="rm">${ms.map((x) => `<option value="${x}" ${x === m ? "selected" : ""}>${x.slice(0, 4)}年${mon(x)}</option>`).join("")}</select></label>
<p>${ED.live ? '<span class="tag t-ok">みんなに見せています</span>' : '<span class="tag t-tm">下書き（まだ見えません）</span>'}${ED.live && (ED.dirty || ED.diff) ? ' <span class="tag t-ng">直した分はまだ見えません</span>' : ""}</p>
<div class="brush"><p class="sub">時間を選んでから、表の欄を押してください。</p><div class="six">${Object.keys(SH).map((c) => `<button data-do="code" data-k="${c}" aria-pressed="${code === c}">${shl(c)}</button>`).join("")}<button data-do="code" data-k="" aria-pressed="${code === ""}">消す</button><button data-do="code" data-k="X" aria-pressed="${code === "X"}">定休日</button></div></div>
<div class="scroll"><table class="ros"><thead><tr><th>日</th>${staff.map((n) => `<th>${nm(n)}</th>`).join("")}<th>人数</th></tr></thead><tbody>${daysOf(m).map((d) => { const w = wday(m, d), h = `<th class="${w === 0 ? "sun" : w === 6 ? "sat" : ""}"><b>${d}</b> ${wd(m, d)}</th>`, n = staff.filter((s) => ED.cells[s.id]?.[d]).length; return ED.closed.includes(d) ? `<tr class="cl">${h}<td colspan="${staff.length + 1}"><button data-do="cell" data-d="${d}">定休日</button></td></tr>` : `<tr>${h}${staff.map((s) => { const c = ED.cells[s.id]?.[d], v = wish(s.id, m)?.days[d]; return `<td><button data-do="cell" data-d="${d}" data-id="${s.id}" class="${c ? "on" : ""}" aria-label="${d}日 ${esc(s.name)} ${c ? shl(c) : "なし"}">${c ? shl(c) : ""}${v?.k === "off" ? "<small>休み希望</small>" : v?.k === "time" ? `<small>${parseInt(v.from)}–${parseInt(v.to)}</small>` : ""}</button></td>`; }).join("")}<td class="${n === 2 ? "" : "ng"}">${n}</td></tr>`; }).join("")}<tr><th>計</th>${staff.map((s) => `<td>${sumOf(ED.cells[s.id]).replace("・", "<br>")}</td>`).join("")}<td></td></tr></tbody></table></div><p></p>
${chk.length ? `<div class="alert"><b>確認してください</b>${chk.map((x) => `<p>${esc(x)}</p>`).join("")}</div>` : '<p><span class="tag t-ok">気になる所はありません</span></p>'}
<button class="wide" data-do="rossave">下書きを保存する</button><p></p><label class="chk"><input type="checkbox" id="rn2" checked>お知らせも出す（LINEにつながっている人には通知）</label><p></p><button class="main" data-do="rospub">${ED.live ? "直した内容をみんなに見せる" : "確定して、みんなに見せる"}</button>${ED.live ? '<button class="quiet" data-do="roshide">みんなの画面から下げる</button>' : ""}<p></p><p class="sub">休み希望の印は、店側の画面だけに出ます。Claudeに「○月のシフトを入れて」と頼むと、Excelの内容をここに下書きで入れられます。</p>`;
  },
  a_shift() {
    const p = A.periods.find((x) => x.month === draft.am) || A.periods.find((x) => x.status === "open") || A.periods[0], staff = activeStaff();
    const nx = new Date(A.today.slice(0, 7) + "-01T00:00:00Z"); nx.setUTCMonth(nx.getUTCMonth() + 1);
    const nextM = nx.toISOString().slice(0, 7), d20 = A.today.slice(0, 7) + "-20", dl = d20 > A.today ? d20 : new Date(Date.parse(A.today) + 5 * 864e5).toISOString().slice(0, 10); // 20日を過ぎていたら5日後
    let t = "";
    if (p) {
      const ds = Array.from({ length: ndays(p.month) }, (_, i) => i + 1);
      const cell = (v) => !v ? "<td>−</td>" : v.k === "ok" ? '<td class="ok">○</td>' : v.k === "off" ? '<td class="off">休</td>' : `<td class="time">${v.from.replace(":00", "")}〜${v.to.replace(":00", "")}</td>`;
      t = `<h2>${mon(p.month)}の希望 <span class="tag ${p.status === "open" ? "t-ok" : "t-no"}">${p.status === "open" ? "受付中" : "受付終了"}</span></h2>
${A.periods.length > 1 ? `<p class="row">${A.periods.map((x) => `<button data-do="amonth" data-m="${x.month}" ${x.month === p.month ? "disabled" : ""}>${mon(x.month)}</button>`).join("")}</p>` : ""}
<div class="scroll"><table><thead><tr><th>名前</th><th>希望</th>${ds.map((d) => `<th class="${["sun", "", "", "", "", "", "sat"][wday(p.month, d)]}"><b>${d}</b><br>${"日月火水木金土"[wday(p.month, d)]}</th>`).join("")}</tr></thead><tbody>${staff.map((s) => { const w = wish(s.id, p.month); return `<tr><th>${esc(s.name)}</th><td>${w ? (w.want_days ?? "−") + (w.want_days != null ? "日" : "") : "未提出"}</td>${ds.map((d) => cell(w?.days[d])).join("")}</tr>`; }).join("")}</tbody></table></div><p></p>
${staff.filter((s) => wish(s.id, p.month)?.note).map((s) => `<div class="box"><h3>${esc(s.name)}さんの連絡</h3><p class="pre">${esc(wish(s.id, p.month).note)}</p></div>`).join("")}
<div class="row"><button data-do="copy" data-m="${p.month}">文章でコピー</button><button data-do="period" data-m="${p.month}" data-s="${p.status === "open" ? "closed" : "open"}">${p.status === "open" ? "受付を終える" : "受付を再開"}</button></div><p class="sub">コピーした文章をClaudeに貼ると、いつものExcelのシフト案になります。</p>`;
    }
    return `${t}<h2>受付を始める・締切を変える</h2><form class="box" id="fp"><label><span>対象の月</span><input type="month" name="month" value="${nextM}" required></label><label><span>締切日</span><input type="date" name="deadline" value="${dl}" required></label><label><span>ひとこと（なくても可）</span><input name="note" maxlength="300"></label><button class="main">この内容で受け付ける</button></form>`;
  },
  a_notice() {
    const s = activeStaff();
    return `<h2>お知らせを送る</h2><form class="box" id="fn"><label><span>種類</span><select name="kind"><option value="notice">お知らせ</option><option value="shift">確定シフト</option></select></label><label><span>件名（LINEに出ます）</span><input name="title" maxlength="60" required></label><label><span>本文（ログインした人だけが読めます）</span><textarea name="body" maxlength="2000"></textarea></label>
<label class="file"><span id="fnn">写真かPDFを付ける</span><input type="file" name="file" accept="image/jpeg,image/png,application/pdf"></label><h3>送る相手</h3>${s.map((m) => `<label class="chk"><input type="checkbox" name="to" value="${m.id}" checked>${esc(m.name)}さん</label>`).join("") || "<p>承認済みのスタッフがいません。</p>"}
<label class="chk"><input type="checkbox" name="notify" checked>LINEで知らせる（人数分の通数を使います）</label><p></p><button class="main" ${s.length ? "" : "disabled"}>送る</button></form>
<h2>送ったお知らせ</h2>${A.notices.map((n) => { const un = n.targets.filter((t) => !t.read); return `<div class="box"><h3>${esc(n.title)}</h3><p class="sub">${ts(n.created_at)}</p><p>${un.length ? `<b>未読 ${un.length}人</b>：${un.map((t) => esc(nameOf(t.member_id))).join("、")}` : '<span class="tag t-ok">全員が読みました</span>'}</p></div>`; }).join("") || "<p>まだありません。</p>"}`;
  },
  a_docs() {
    const s = activeStaff();
    const due = new Date(Date.parse(A.today) + 14 * 864e5).toISOString().slice(0, 10);
    const ct = s.map((m) => {
      const c = R.contracts.find((x) => x.id === m.id) || {}, x = R.renewals.find((r) => r.member_id === m.id && r.status !== "done"), old = R.renewals.filter((r) => r.member_id === m.id && r.status === "done");
      return `<div class="box"><div class="head"><h3>${esc(m.name)}さん</h3>${x ? `<span class="tag ${RST[x.status][1]}">${{ waiting: "署名待ち", talk: "相談あり", signed: "署名が届きました" }[x.status]}</span>` : ""}</div>
<p>${c.contract_end ? `いまの契約：${ymd(c.contract_start)}〜${ymd(c.contract_end)}（あと${c.days_left}日）` : "契約の日付が未登録です"}</p>
${x ? `<p>更新後：${ymd(x.start_on)}〜${ymd(x.end_on)}　期限 ${md(x.due_on)}</p>${x.status === "talk" ? "<p>LINEのトークで話してください。条件を変えるときは、取り消して作り直します。</p>" : ""}<div class="row fit">${x.has_photo ? `<button data-do="open" data-a="r_file" data-id="${x.id}" data-photo="1">届いた写真を見る</button>` : ""}${x.method === "screen" ? `<button data-do="rcheck" data-id="${x.id}">署名を見る</button>` : `<button data-do="open" data-a="r_file" data-id="${x.id}">PDFを開く</button>`}${x.status === "signed" || x.way === "paper" ? `<button data-do="rdone" data-id="${x.id}">${x.status === "signed" ? "確認して完了にする" : "紙で受け取った"}</button>` : ""}<button data-do="rcancel" data-id="${x.id}">取り消す</button></div>`
  : c.contract_end ? `<details><summary>更新書を作る</summary><form data-draft="${m.id}"><div class="row"><label><span>時給 平日</span><input name="wage_weekday" type="number" inputmode="numeric" value="1400" required></label><label><span>時給 土日祝</span><input name="wage_holiday" type="number" inputmode="numeric" value="1450" required></label></div><label><span>変わること・特記（なくても可）</span><textarea name="extra" maxlength="500"></textarea></label><label><span>提出の期限</span><input type="date" name="due_on" value="${due}" required></label><button class="main">内容を確認する</button></form></details>` : ""}
<details ${c.contract_end ? "" : "open"}><summary>契約の日付を${c.contract_end ? "直す" : "入れる"}</summary><form data-ct="${m.id}"><label><span>最初の雇入れ日</span><input type="date" name="hired_on" value="${c.hired_on || ""}" required></label><label><span>いまの契約の開始日</span><input type="date" name="start_on" value="${c.contract_start || ""}" required></label><p class="sub">終わりの日は、1年後で自動計算します。</p><button class="main">保存する</button></form></details>
${old.map((r) => `<button class="wide" data-do="open" data-a="r_file" data-id="${r.id}">控え ${ymd(r.start_on)}〜</button>`).join("")}</div>`;
    }).join("");
    return `<h2>契約の更新（全員1年契約）</h2>${ct || "<p>承認済みのスタッフがいません。</p>"}`;
  },
  a_papers() {
    const s = activeStaff();
    return `${s.map((m) => { const ds = A.docs.filter((d) => d.member_id === m.id); return `<div class="box"><h3>${esc(m.name)}さん</h3><p class="sub">契約書の受け取り：${m.e_delivery === "yes" ? "LINEを希望" : m.e_delivery === "no" ? "紙を希望" : "未回答"}</p>${ds.map((d) => `<div style="border-top:1px solid var(--line);padding:10px 0"><div class="head"><b>${esc(d.title)}</b><span class="tag ${DOC[d.status][1]}">${d.status === "submitted" ? "確認待ち" : DOC[d.status][0]}</span></div><p class="sub">${WAY[d.way]}${d.due_on ? `　期限 ${md(d.due_on)}` : ""}</p><div class="row fit">${d.file_name ? `<button data-do="open" data-a="doc_file" data-id="${d.id}">開く</button>` : ""}${d.way !== "give" && d.status !== "done" ? `<button data-do="docst" data-id="${d.id}" data-s="done">受け取り済みにする</button>` : ""}${d.way !== "give" && d.status !== "waiting" ? `<button data-do="docst" data-id="${d.id}" data-s="waiting">出し直しを頼む</button>` : ""}</div></div>`).join("") || "<p>書類はまだありません。</p>"}</div>`; }).join("") || "<p>承認済みのスタッフがいません。</p>"}`;
  },
  a_addpaper() {
    const s = activeStaff();
    return `<h2>書類を渡す・出してもらう</h2><form class="box" id="fd"><label><span>スタッフ</span><select name="member_id">${s.map((m) => `<option value="${m.id}">${esc(m.name)}</option>`).join("")}</select></label><label><span>書類名</span><input name="title" list="dl" maxlength="60" required><datalist id="dl"><option>雇用契約書<option>美容師免許証のコピー<option>履歴書（写真付き）<option>医師の診断書<option>誓約書</datalist></label>
<label><span>受け渡し</span><select name="way"><option value="give">店から渡す（ファイルを送る）</option><option value="upload">写真で出してもらう</option><option value="post">原本を郵送してもらう</option></select></label><p class="sub">マイナンバーと診断書は、写真では集めず郵送にします。</p>
<div id="gv"><label class="file"><span id="fdn">渡すファイルを選ぶ</span><input type="file" name="file" accept="image/jpeg,image/png,application/pdf"></label><label class="chk"><input type="checkbox" name="is_contract">契約書・労働条件通知書である</label></div>
<label><span>期限（なくても可）</span><input type="date" name="due_on"></label><label><span>説明（なくても可）</span><input name="note" maxlength="300"></label><label class="chk"><input type="checkbox" name="notify" checked>LINEで知らせる</label><p></p><button class="main" ${s.length ? "" : "disabled"}>追加する</button></form>`;
  },
  a_set() {
    return `${saverBox()}<div class="box"><h3>LINE公式アカウント</h3>${A.line.connected ? `<p><span class="tag t-ok">つながっています</span> ${esc(A.line.name)}（${esc(A.line.basic_id)}）</p>` : `<p><span class="tag t-ng">未接続</span></p>`}<p>LINE Developersの「チャネル基本設定」にある2つを貼ってください。受信の設定とメニューの登録まで自動で終わります。</p>
<form id="fc" autocomplete="off"><label><span>チャネルID</span><input name="channel_id" inputmode="numeric" required></label><label><span>チャネルシークレット</span><input name="channel_secret" type="password" autocomplete="new-password" required></label><button class="main">${A.line.connected ? "つなぎ直す" : "つなぐ"}</button></form></div>`;
  },
};
const activeStaff = () => A.members.filter((m) => m.status === "active" && m.role === "staff");
// 新しい人の進み具合。全部そろったら、今いる人の画面へ切り替える
const freshBox = () => activeStaff().filter((m) => m.kind === "new").map((m) => { const ds = A.docs.filter((d) => d.member_id === m.id), left = ds.filter((d) => d.status !== "done"); return `<div class="box"><h3>${esc(m.name)}さんの入社の準備</h3><p>${left.length ? `残り：${left.map((d) => esc(d.title) + (d.status === "submitted" ? "（確認待ち）" : "")).join("、")}` : "書類がそろいました。"}</p>${left.some((d) => d.status === "submitted") ? '<button class="wide" data-go="a_papers">書類を確認する</button><p></p>' : ""}<button class="${left.length ? "wide" : "main"}" data-do="member" data-id="${m.id}" data-s="active" data-n="1" data-k="current" data-left="${left.length}">今いる人の画面に切り替える</button></div>`; }).join("");
const lastOf = (id, m) => Math.max(0, ...Object.keys(RO.rosters.find((x) => x.month === m && x.live)?.cells[id] || {}).map(Number));
const cardState = (s, m) => C.cards.some((c) => c.member_id === s.id && c.month === m) ? "ok" : s.kind === "new" ? "wait" : m < A.today.slice(0, 7) || +A.today.slice(8) >= (lastOf(s.id, m) || 25) ? "miss" : "wait";
const checkMonth = () => monC || (+A.today.slice(8) <= 10 ? prevMon(A.today.slice(0, 7)) : A.today.slice(0, 7));
// 先月分は、店の利用開始より前なら数えない
const monthMiss = () => { const now = A.today.slice(0, 7), d = +A.today.slice(8), m = d <= 10 ? prevMon(now) : now; return { m, n: d > 10 && d < 25 ? 0 : activeStaff().filter((s) => (s.created_at || "").slice(0, 7) <= m && cardState(s, m) === "miss").length }; };
const REQ = { first: ["はじめてのパスワード", "を決めました。"], forgot: ["パスワードを忘れた", "が新しいパスワードを申請しています。承認すると、前の携帯では開けなくなります。"], join: ["新しい登録", "が登録を申請しています。"] };
const reqBox = () => K.requests.map((q) => `<div class="box"><h3>${REQ[q.type][0]}</h3><p><b>${esc(q.name)}さん</b>${REQ[q.type][1]}${q.type === "join" ? `<br>本人の選択：${q.kind === "new" ? "これから働く" : "今働いている"}` : ""}</p><p>番号 <b>${esc(q.code)}</b>　<span class="sub">${ts(q.created_at)}</span></p><p class="sub">本人に番号を聞いて、同じなら承認してください。</p>${q.type === "join" ? `<div class="row"><button data-do="req" data-id="${q.id}" data-ok="1" data-k="new" data-name="${esc(q.name)}">新しい人として承認</button><button data-do="req" data-id="${q.id}" data-ok="1" data-k="current" data-name="${esc(q.name)}">今いる人として承認</button></div>` : `<button class="main" data-do="req" data-id="${q.id}" data-ok="1">承認する</button>`}<p></p><button class="wide" data-do="req" data-id="${q.id}">断る</button></div>`).join("");
const linkBox = () => `<h2>スタッフに送るリンク</h2><div class="box"><p>スタッフだけに送ってください。このリンクを開いた人に、名前の一覧が出ます。</p><button class="main" data-do="link">リンクをコピーする</button><p></p><button class="wide" data-do="relink">リンクを作り直す（外に漏れたとき）</button></div><form class="box" id="fm"><h3>名前を足す</h3><label><span>お名前</span><input name="name" maxlength="40" required></label><label><span>どちらですか</span><select name="kind"><option value="current">今いる人</option><option value="new">これから働く人</option></select></label><button class="main">足す</button></form>`;
const saverBox = () => { const v = C.saver, late = v.last_seen_at && Date.now() - Date.parse(v.last_seen_at) > 3 * 3600e3; return `<div class="box"><h3>Mac miniへの保存</h3><p>${!v.paired ? `<span class="tag t-ng">まだつながっていません</span></p><p class="sub">届いたものは消えずに残っています。つなぐと、これまでの分もまとめて保存します。` : v.note === "no_disk" ? `<span class="tag t-ng">外付けSSDが見つかりません</span></p><p class="sub">SSDをつなぐと自動で再開します。` : v.note === "error" ? `<span class="tag t-ng">保存できなかったものがあります</span></p><p class="sub">10分ごとにやり直します。` : late ? `<span class="tag t-ng">しばらく動いていません</span></p><p class="sub">Mac miniの電源とネットを確認してください。` : `<span class="tag t-ok">動いています</span></p><p class="sub">`}${v.last_seen_at ? `最後の確認 ${ts(v.last_seen_at)}　` : ""}保存待ち ${v.wait}件</p></div>`; };
const wish = (id, m) => A.wishes.find((w) => w.member_id === id && w.month === m);
// 気になる所を並べるだけで、確定は止めない
function rosCheck(staff) {
  const m = ED.month, o = [], ds = daysOf(m).filter((d) => !ED.closed.includes(d)), at = (s, d) => ED.cells[s.id]?.[d], li = (x) => x.join("・") + "日";
  const few = ds.filter((d) => staff.filter((s) => at(s, d)).length !== 2); if (few.length) o.push(`2人になっていない日：${li(few)}`);
  const late = ds.filter((d) => staff.some((s) => at(s, d)) && !staff.some((s) => at(s, d) === "A")); if (late.length) o.push(`18時までいる人がいない日：${li(late)}`);
  for (const s of staff) {
    const w = wish(s.id, m)?.days || {}, off = ds.filter((d) => at(s, d) && w[d]?.k === "off"), over = ds.filter((d) => at(s, d) && w[d]?.k === "time" && (SH[at(s, d)][1] > parseInt(w[d].to) + (w[d].to.endsWith("30") ? .5 : 0) || SH[at(s, d)][0] < parseInt(w[d].from) + (w[d].from.endsWith("30") ? .5 : 0)));
    if (off.length) o.push(`${s.name}さん：休み希望の日に入っています（${li(off)}）`);
    if (over.length) o.push(`${s.name}さん：希望の時間からはみ出しています（${li(over)}）`);
    let n = 0; const run = daysOf(m).filter((d) => (n = at(s, d) ? n + 1 : 0) === 4); if (run.length) o.push(`${s.name}さん：4日以上続いています（${li(run)}まで）`);
  }
  return o;
}
addEventListener("beforeunload", (e) => { if (ED?.dirty && !DEMO) e.preventDefault(); });
const nameOf = (id) => A.members.find((m) => m.id === id)?.name || "";
const sentMsg = (r, base) => r.reason ? toast(`${base}。LINEの通知は送れませんでした：${r.reason}`, true) : toast(r.sent ? `${base}（LINE ${r.sent}通）` : base);
async function put(file, target) {
  if (file.size > 10 * 1024 * 1024) throw new Error("ファイルが大きすぎます。10MBまでにしてください");
  if (!DEMO) { const r = await fetch(target.url, { method: "PUT", headers: { "Content-Type": file.type }, body: file }); if (!r.ok) throw new Error("ファイルを送れませんでした。もう一度お試しください"); }
}
const form = (id, f) => { const el = $(id); if (el) el.onsubmit = (e) => { e.preventDefault(); run(el.querySelector("button.main"), () => f(el, new FormData(el))); }; };
const pickName = (inp, lab) => { const i = $(inp); if (i) i.onchange = () => { if (i.files[0]) $(lab).textContent = i.files[0].name; }; };
const keep = () => { if ($("#want")) { draft.want = $("#want").value; draft.note = $("#note").value; } };
let ink = null, shots = [], sides = {}, cardM = "", cardA = "";
// 表の字が読める大きさ（長辺2400px）に縮める。位置情報などの付帯情報もここで消える
async function shrink(f) {
  const u = URL.createObjectURL(f);
  try {
    const i = await new Promise((ok, ng) => { const x = new Image(); x.onload = () => ok(x); x.onerror = () => ng(new Error("開けない写真があります。スクリーンショットなどで選び直してください")); x.src = u; });
    const s = Math.min(1, 2400 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement("canvas");
    c.width = Math.round(i.naturalWidth * s); c.height = Math.round(i.naturalHeight * s); c.getContext("2d").drawImage(i, 0, 0, c.width, c.height);
    const b = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.85)); c.width = 0;
    if (!b) throw new Error("写真を読み込めませんでした。もう一度選んでください");
    return b;
  } finally { URL.revokeObjectURL(u); }
}
function drawShots() {
  $("#th").innerHTML = shots.map((x, i) => `<figure><img src="${x.url}" alt="選んだ写真${i + 1}"><button type="button" data-do="rmshot" data-i="${i}">外す</button></figure>`).join("");
  const b = $("#fr button.main"); b.disabled = !shots.length; b.textContent = shots.length ? `${shots.length}枚を送る` : "写真を選ぶと送れます";
}
const clearShots = () => { shots.forEach((x) => URL.revokeObjectURL(x.url)); shots = []; };
const upPdf = async (id, r) => { const blob = await Renew.pdf(r); if (blob.size < 5000) throw new Error("PDFを作れませんでした"); await put(blob, await api("a_renew_upload", { id })); };
const after = {
  a_staff() { form("#fm", async (_, d) => { const kind = d.get("kind"), name = d.get("name").trim(), r = await api("a_k_add", { name, kind }); await api("a_member", { id: r.member_id, status: "active", name, kind }); await reload(`${name}さんを足しました`); }); },
  home() { after.docs(); },
  card() {
    Object.values(sides).forEach((x) => URL.revokeObjectURL(x.url)); sides = {};
    const m = $("#km"); if (m) m.onchange = () => { cardM = m.value; draw(); };
    app.querySelectorAll("[data-side]").forEach((i) => (i.onchange = () => run(null, async () => {
      const f = i.files[0], k = i.dataset.side; i.value = ""; if (!f) return;
      const blob = await shrink(f); if (!$("#s-" + k)) return;
      if (sides[k]) URL.revokeObjectURL(sides[k].url);
      sides[k] = { blob, url: URL.createObjectURL(blob) };
      $("#s-" + k).innerHTML = `<img src="${sides[k].url}" alt="${k === "front" ? "表" : "裏"}の写真">`; i.previousElementSibling.textContent = "撮り直す";
      const b = $("#fk button.main"), ok = sides.front && sides.back; b.disabled = !ok; b.textContent = ok ? `${mon(cardM)}分を送る` : `あとは${sides.front ? "裏" : "表"}だけです`;
    })));
    form("#fk", async () => {
      toast("送っています。画面を閉じないでください");
      const s = sides, month = cardM, r = await api("c_start", { month });
      await Promise.all([put(s.front.blob, { url: r.urls[0] }), put(s.back.blob, { url: r.urls[1] })]);
      await api("c_done", { id: r.id }); await reload(`${mon(month)}分のタイムカードを送りました`); scrollTo(0, 0);
    });
  },
  a_roster() { $("#rm").onchange = (e) => { if (ED.dirty && !confirm("保存していない変更が消えます。よろしいですか？")) { e.target.value = ED.month; return; } rosM = e.target.value; ED = null; draw(); }; },
  a_card() { $("#ka").onchange = (e) => { cardA = e.target.value; draw(); }; },
  report() {
    clearShots(); const inp = $("#rp");
    inp.onchange = () => run(null, async () => {
      const fs = [...inp.files]; inp.value = ""; if (!fs.length) return;
      if (shots.length + fs.length > 10) throw new Error("写真は10枚までです");
      toast("写真を準備しています");
      for (const f of fs) { const blob = await shrink(f); if (!$("#th")) return; shots.push({ blob, url: URL.createObjectURL(blob) }); drawShots(); }
      toast(`${shots.length}枚を選びました`);
    });
    form("#fr", async (_, d) => {
      toast("送っています。画面を閉じないでください");
      const list = [...shots], r = await api("report_start", { report_on: d.get("report_on"), note: d.get("note"), mimes: list.map(() => "image/jpeg") });
      await Promise.all(list.map((x, i) => put(x.blob, { url: r.urls[i] })));
      await api("report_done", { id: r.id }); api("read", { id: r.id }).catch(() => {}); clearShots(); // 読み取りは裏で進め、待たせない
      await reload("報告を送りました。おつかれさまでした"); scrollTo(0, 0);
    });
  },
  sign() { ink = Renew.pad(app.querySelector(".pad")); },
  a_sign() { ink = Renew.pad(app.querySelector(".pad")); },
  shift() { const f = $("#tf"), t = $("#tt"); if (f) { f.onchange = () => (tFrom = f.value); t.onchange = () => (tTo = t.value); } },
  notice() { app.querySelectorAll("details[data-n]").forEach((d) => (d.ontoggle = () => { const n = H.notices.find((x) => x.id === d.dataset.n); if (d.open && !n.read_at) { n.read_at = new Date().toISOString(); api("notice_read", { id: n.id }).catch(() => (n.read_at = null)); } })); },
  docs() { app.querySelectorAll("[data-rup]").forEach((i) => (i.onchange = () => { const f = i.files[0]; if (!f) return; i.disabled = true; run(null, async () => { try { toast("送っています"); await put(f, await api("r_photo", { id: i.dataset.rup, mime: f.type })); await api("r_photo_done", { id: i.dataset.rup }); await reload("契約更新書を出しました"); } finally { i.disabled = false; i.value = ""; } }); }));
    app.querySelectorAll("[data-up]").forEach((i) => (i.onchange = () => { const f = i.files[0]; if (!f) return; i.disabled = true; run(null, async () => { try { toast("送っています"); const g = f.type === "application/pdf" ? f : await shrink(f), u = await api("doc_upload", { id: i.dataset.up, mime: g.type }); await put(g, u); await api("doc_uploaded", { id: i.dataset.up, name: g === f ? f.name : f.name.replace(/\.[^.]*$/, "") + ".jpg" }); await reload("書類を出しました"); } finally { i.disabled = false; i.value = ""; } }); })); },
  a_shift() { form("#fp", async (_, d) => { await api("a_period", { month: d.get("month"), deadline: d.get("deadline"), note: d.get("note"), status: "open" }); draft.am = d.get("month"); await reload("受付を始めました"); }); },
  a_notice() {
    pickName("#fn [name=file]", "#fnn");
    form("#fn", async (_, d) => {
      const f = d.get("file"); let path = null;
      if (f?.size) { const u = await api("a_upload", { for: "notice", mime: f.type }); await put(f, u); path = u.path; }
      const r = await api("a_notice", { kind: d.get("kind"), title: d.get("title"), body: d.get("body"), to: d.getAll("to"), notify: !!d.get("notify"), path, file_name: f?.name });
      await reload(); sentMsg(r, "お知らせを出しました");
    });
  },
  a_docs() {
    app.querySelectorAll("form[data-ct],form[data-draft]").forEach((f) => (f.onsubmit = (e) => { e.preventDefault(); run(f.querySelector("button"), async () => {
      const d = Object.fromEntries(new FormData(f));
      if (f.dataset.ct) { await api("a_contract", { ...d, member_id: f.dataset.ct }); return reload("契約の日付を保存しました"); }
      cur = { ...(await api("a_renew_draft", { ...d, member_id: f.dataset.draft })), member_id: f.dataset.draft, view: "a_sign" }; draw(); scrollTo(0, 0);
    }); }));
    pickName("#fd [name=file]", "#fdn");
    const w = $("#fd [name=way]"); if (!w) return; w.onchange = () => ($("#gv").hidden = w.value !== "give");
    form("#fd", async (_, d) => {
      const f = d.get("file"), way = d.get("way"); let path = null;
      if (way === "give" && f?.size) { const u = await api("a_upload", { for: "doc", mime: f.type }); await put(f, u); path = u.path; }
      const r = await api("a_doc_add", { member_id: d.get("member_id"), title: d.get("title"), way, is_contract: way === "give" && !!d.get("is_contract"), due_on: d.get("due_on"), note: d.get("note"), notify: !!d.get("notify"), path, file_name: f?.name });
      await reload(); sentMsg(r, "書類を追加しました");
    });
  },
  a_addpaper() { after.a_docs(); },
  a_month() { $("#mc").onchange = (e) => { monC = e.target.value; draw(); }; },
  a_set() { form("#fc", async (_, d) => { const r = await api("a_connect", { channel_id: d.get("channel_id"), channel_secret: d.get("channel_secret") }); await reload(`${r.name}とつながりました`); }); },
};
const acts = {
  async names() { box.set("claim", null); await lockNames(); },
  name(d) { pickd = names.find((n) => n.id === d.id); lockPw(); },
  admin() { pickd = { admin: true }; lockPw(); },
  forgot() { paint(`<h1>パスワードを決め直す</h1><p>${esc(pickd.name)}さんの新しいパスワードを決めてください。店が承認すると開けます。</p><form class="box" id="lk">${pwBox("新しいパスワード（3文字以上）", 3)}<button class="main">これで申請する</button></form>${back}`); showPw(); form("#lk", (_, d) => ask({ id: pickd.id }, d)); },
  join() { joinStep(); },
  recheck() { return lockWait(); },
  async unclaim() { box.set("claim", null); await lockNames(); },
  async lock() { if (!confirm("鍵をかけます。次に開くときはパスワードが必要です。よろしいですか？")) return; if (DEMO) return void (location.search = "?demo=first"); await api("k_logout", { device: box.get("device"), token }).catch(() => {}); box.set("device", null); token = ""; H = A = R = C = K = RO = ED = cur = null; draft = {}; page = "home"; await boot(); },
  async req(d) { if (!d.ok && !confirm("この申請を断ります。よろしいですか？")) return; const r = await api("a_k_req_decide", { id: d.id, ok: !!d.ok, kind: d.k }); if (d.ok && d.k) await api("a_member", { id: r.member_id, status: "active", name: d.name, kind: d.k }); await reload(d.ok ? "承認しました" : "断りました"); },
  async link() { await navigator.clipboard.writeText(K.link); toast("コピーしました。LINEに貼って送ってください"); },
  async relink() { if (!confirm("前に送ったリンクは使えなくなります。すでに自動で開ける携帯は、そのまま使えます。よろしいですか？")) return; await api("a_k_entry_renew"); await reload("新しいリンクにしました"); },
  rosm(d) { rosM = d.m; draw(); },
  code(d) { code = d.k; draw(); },
  cell(d) {
    const n = +d.d, shut = ED.closed.includes(n);
    if (code === "X" || shut) { if (shut) ED.closed = ED.closed.filter((x) => x !== n); else { if (Object.values(ED.cells).some((c) => c[n]) && !confirm(`${n}日の出勤を消して定休日にします。よろしいですか？`)) return; ED.closed.push(n); Object.values(ED.cells).forEach((c) => delete c[n]); } }
    else { const c = (ED.cells[d.id] ||= {}); if (!code || c[n] === code) delete c[n]; else c[n] = code; }
    ED.dirty = true; draw();
  },
  async rossave() { await api("a_s_save", { month: ED.month, cells: ED.cells, closed: ED.closed }); rosM = ED.month; ED = null; await reload("下書きを保存しました"); },
  async rospub() {
    const m = ED.month, was = ED.live, tell = $("#rn2").checked, chk = rosCheck(activeStaff());
    if (!confirm(`${mon(m)}のシフトを、スタッフ全員に見せます。${chk.length ? `確認の項目が${chk.length}つ残っています。` : ""}よろしいですか？`)) return;
    await api("a_s_save", { month: m, cells: ED.cells, closed: ED.closed, publish: true }); rosM = m; ED = null;
    const to = activeStaff().map((s) => s.id), r = tell && to.length ? await api("a_notice", { kind: "shift", title: was ? `${mon(m)}のシフトが変わりました` : `${mon(m)}のシフトが確定しました`, body: "「シフト」の「みんなのシフト」で、全員分を見られます。", to, notify: A.line.connected }) : { sent: 0 };
    await reload(); sentMsg(r, "みんなに見せました"); scrollTo(0, 0);
  },
  async roshide() { if (!confirm("みんなの画面からこの月のシフトを下げます。下書きは残ります。よろしいですか？")) return; await api("a_s_hide", { month: ED.month }); rosM = ED.month; ED = null; await reload("下げました"); },
  demo(d) { location.search = "?demo=" + d.k; },
  kind(d) { joinStep(d.k); },
  card(d) { cardM = d.m; go("card"); },
  async kopen(d, b) { const r = await api("a_c_view", { id: d.id }); C.cards.find((x) => x.id === d.id).seen_at ||= new Date().toISOString(); b.closest(".box").querySelector(".photos").innerHTML = r.urls.map((u, i) => `<p><b>${i ? "裏" : "表"}</b></p><a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="タイムカードの${i ? "裏" : "表"}"></a>`).join(""); b.remove(); },
  async kremind(d) { if (!confirm(`まだの${d.c}人にLINEを送ります。よろしいですか？`)) return; const r = await api("a_c_remind", { month: d.m }); if (r.sent) toast(`${r.sent}人に送りました`); else toast(r.reason || "まだの人はいません", !!r.reason); },
  async reread(d) { toast("読み取っています。1分ほどかかることがあります"); await api("read", { id: d.id }); await reload("読み取りました"); },
  rmshot(d) { URL.revokeObjectURL(shots[d.i].url); shots.splice(d.i, 1); drawShots(); },
  async ropen(d, b) { const r = await api("a_report", { id: d.id }); A.reports.find((x) => x.id === d.id).seen_at ||= new Date().toISOString(); b.closest(".box").querySelector(".photos").innerHTML = r.urls.map((u, i) => `<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="報告の写真${i + 1}"></a>`).join(""); b.remove(); },
  async rdel(d) { if (!confirm("この報告と写真を削除します。元に戻せません。よろしいですか？")) return; await api("a_report_delete", { id: d.id }); await reload("削除しました"); },
  renew(d) { cur = { view: "sign", id: d.id }; draw(); scrollTo(0, 0); },
  async rsign() { const x = R.renewals.find((r) => r.id === cur.id), png = ink(); if (!png) throw new Error("枠の中に、お名前を書いてください"); await api("r_sign", { id: x.id, hash: x.body_hash, png }); page = "docs"; cur = null; await reload("署名を送りました"); scrollTo(0, 0); },
  async rtalk() { await api("r_talk", { id: cur.id }); page = "docs"; cur = null; await reload("相談の希望を伝えました"); scrollTo(0, 0); },
  async rsend() { const png = ink(); if (!png) throw new Error("枠の中に署名してください"); const notify = $("#rn").checked; await upPdf(cur.id, { body: cur.body, hash: cur.hash, company_sign: png, sent_at: Date.now() }); const r = await api("a_renew_send", { id: cur.id, png, notify }); cur = null; await reload(); sentMsg(r, "契約更新書を送りました"); scrollTo(0, 0); },
  async rcheck(d, b) { const r = await api("a_renew_view", { id: d.id }); b.closest(".box").insertAdjacentHTML("beforeend", `<div class="paper"><p>${ts(r.signed_at)}に署名</p><img alt="本人の署名" style="width:100%" src="${r.member_sign}"></div>`); b.remove(); },
  async rdone(d) { const x = R.renewals.find((r) => r.id === d.id); if (!confirm("更新を完了にして、契約の日付を1年進めます。よろしいですか？")) return; if (x.method === "screen") await upPdf(d.id, await api("a_renew_view", { id: d.id })); await api("a_renew_done", { id: d.id }); await reload("契約を更新しました"); },
  async rcancel(d) { if (!confirm("この契約更新書を取り消します。スタッフの画面からも消えます。よろしいですか？")) return; await api("a_renew_cancel", { id: d.id }); await reload("取り消しました"); },
  brush(d) { keep(); brush = d.k; draw(); },
  day(d) { keep(); if (brush === "time" && tFrom >= tTo) throw new Error("終わりの時間を、始まりより後にしてください"); draft.days[d.d] = brush === "time" ? { k: "time", from: tFrom, to: tTo } : { k: brush }; draw(); },
  fill(d) { keep(); for (let i = 1; i <= ndays(draft.of); i++) draft.days[i] ||= { k: d.k }; draw(); },
  month(d) { draft = { month: d.m }; draw(); },
  amonth(d) { draft.am = d.m; draw(); },
  async submit() { keep(); const m = draft.of; await api("shift_submit", { month: m, days: draft.days, want_days: draft.want, note: draft.note }); draft = { month: m }; await reload(`${mon(m)}のシフト希望を出しました`); scrollTo(0, 0); },
  async consent(d) { await api("consent", { value: d.v }); await reload("受け取り方を記録しました"); },
  async ack(d) { await api("doc_ack", { id: d.id }); await reload("確認を記録しました"); },
  async posted(d) { await api("doc_posted", { id: d.id }); await reload("店に伝えました"); },
  async open(d) { const r = await api(d.a, { id: d.id, photo: !!d.photo }); if (DEMO) return toast("見本なのでファイルはありません"); if (window.liff?.isInClient()) liff.openWindow({ url: r.url, external: true }); else location.href = r.url; },
  async member(d) { const m = A.members.find((x) => x.id === d.id); if (d.s === "stopped" && !confirm(`${m.name}さんが使えなくなります。よろしいですか？`)) return; if (+d.left && !confirm(`まだ終わっていない書類が${d.left}件あります。切り替えてもよろしいですか？`)) return; const r = await api("a_member", { id: d.id, status: d.s, name: m.name, notify: !!d.n, kind: d.k }); await reload(); sentMsg(r, d.s === "active" ? "使えるようにしました" : "止めました"); },
  async remind(d) { if (!confirm(`未提出の${d.c}人にLINEを送ります。よろしいですか？`)) return; const r = await api("a_remind", { month: d.m }); if (r.sent) toast(`${r.sent}人に送りました`); else toast(r.reason || "未提出の人はいません", !!r.reason); },
  async period(d) { const p = A.periods.find((x) => x.month === d.m); await api("a_period", { ...p, status: d.s }); await reload(d.s === "open" ? "受付を再開しました" : "受付を終えました"); },
  async docst(d) { await api("a_doc_status", { id: d.id, status: d.s }); await reload("変更しました"); },
  async copy(d) {
    const g = (days, k) => Object.entries(days).filter(([, v]) => v.k === k).map(([x]) => x + "日").join("、") || "なし";
    const t = `キレイ鶴見店 ${d.m.replace("-", "年")}月のシフト希望\n` + activeStaff().map((s) => { const w = wish(s.id, d.m); return `\n■${s.name}さん\n` + (!w ? "未提出" : `休み：${g(w.days, "off")}\n時間指定：${Object.entries(w.days).filter(([, v]) => v.k === "time").map(([x, v]) => `${x}日（${hm(v.from)}〜${hm(v.to)}）`).join("、") || "なし"}\n出られる：${g(w.days, "ok")}\n希望日数：${w.want_days ?? "指定なし"}\n連絡：${w.note || "なし"}`); }).join("\n");
    await navigator.clipboard.writeText(t); toast("コピーしました");
  },
};

// ── 見本（架空のデータ。通信しない） ─────────────────
let D;
function demoData() {
  const now = new Date(Date.now() + 9 * 3600e3), today = now.toISOString().slice(0, 10), nx = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)), m = nx.toISOString().slice(0, 7);
  const dl = new Date(now.getTime() + 7 * 864e5).toISOString().slice(0, 10), t = new Date().toISOString();
  const days = (f) => Object.fromEntries(Array.from({ length: ndays(m) }, (_, i) => [i + 1, f(i + 1, wday(m, i + 1))]));
  const me = DEMO === "admin" ? { id: "a", name: "店長", role: "admin" } : { id: "s1", name: "見本 花子", role: "staff", kind: DEMO === "new" ? "new" : "current", e_delivery: null };
  const doc = (id, mid, title, way, status, o = {}) => ({ id, member_id: mid, title, way, status, note: "", due_on: null, file_name: null, is_contract: false, ...o });
  const pic = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="#eeeeee"/><text x="300" y="210" font-size="34" text-anchor="middle" fill="#555555">入客表の写真（見本）</text></svg>');
  return { me, today, m, pic, reports: DEMO === "admin" ? [{ id: "p1", member_id: "s2", report_on: today, note: "カラー剤を1本開封しました。", n: 2, sent_at: t, seen_at: null }] : [],
    members: [{ id: "a", name: "店長", role: "admin", status: "active" }, { id: "s1", name: "見本 花子", role: "staff", status: "active", e_delivery: "yes" }, { id: "s2", name: "見本 桜", role: "staff", status: "active", e_delivery: "no" }, { id: "s3", name: "見本 梅子", role: "staff", status: "active", e_delivery: null }, { id: "s5", name: "見本 楓", role: "staff", status: "active", kind: "new", e_delivery: "yes" }, { id: "s4", name: "見本 椿", role: "staff", status: "pending", kind: "new", created_at: t }],
    periods: [{ month: m, deadline: dl, note: "土日に出られる日を教えてください。", status: "open" }],
    wishes: [{ member_id: "s2", month: m, days: days((d, w) => w === 1 || w === 2 ? { k: "off" } : { k: "ok" }), want_days: 12, note: "15日は子どもの行事があります。", submitted_at: t }, { member_id: "s3", month: m, days: days((d, w) => w === 0 ? { k: "off" } : d % 5 === 0 ? { k: "time", from: "10:00", to: "15:00" } : { k: "ok" }), want_days: 8, note: "", submitted_at: t }],
    notices: [{ id: "n1", kind: "notice", title: "年始の営業について", body: "年始は5日から営業します。\n4日は店内の準備だけ行います。", created_at: t, file_name: null, targets: [{ member_id: "s1", read: false }, { member_id: "s2", read: true }, { member_id: "s3", read: true }] }, { id: "n2", kind: "shift", title: "シフトが確定しました", body: "添付の表を確認してください。", created_at: t, file_name: "シフト表.pdf", targets: [{ member_id: "s1", read: true }, { member_id: "s2", read: true }, { member_id: "s3", read: true }] }],
    cards: DEMO === "admin" ? [{ id: "k1", member_id: "s2", month: today.slice(0, 7), sent_at: t, seen_at: null }] : [],
    docs: DEMO === "new" ? [doc("d2", "s1", "写真付きの履歴書", "upload", "waiting", { note: "全体が読めるように撮ってください。" }), doc("d3", "s1", "美容師免許証のコピー", "upload", "waiting", { note: "文字が読めるように撮ってください。" }), doc("d4", "s1", "医師の診断書", "post", "waiting", { note: "感染症がないことを確認する診断書です。保健所への提出に使います。" })] : [doc("d5", "s5", "写真付きの履歴書", "upload", "done", { file_name: "履歴書.jpg" }), doc("d6", "s5", "美容師免許証のコピー", "upload", "submitted", { file_name: "免許証.jpg" }), doc("d7", "s5", "医師の診断書", "post", "waiting"), doc("d1", "s1", "雇用契約書", "give", "waiting", { file_name: "雇用契約書.pdf", is_contract: true, note: "内容を読んで、下のボタンを押してください。" }), doc("d4", "s2", "美容師免許証のコピー", "upload", "submitted", { file_name: "免許証.jpg" })],
  };
}
function demoRenew() {
  const y = +D.today.slice(0, 4), end = new Date(Date.parse(D.today) + 41 * 864e5).toISOString().slice(0, 10), st = new Date(Date.parse(end) + 864e5).toISOString().slice(0, 10), en = `${+st.slice(0, 4) + 1}` + end.slice(4), back = `${+st.slice(0, 4) - 1}` + st.slice(4);
  const body = { title: "契約更新書（兼 労働条件通知書）", lead: "会社と下記署名の従業員は、次の条件で雇用契約を更新します。", company: "会社の代表", rows: [["氏名", "見本 花子 様"], ["更新後の契約期間", `${ymd(st)}から${ymd(en)}まで（1年間・期間の定めあり）`], ["時給", "平日 1,400円／土曜・日曜・祝日 1,450円"], ["シフト", "曜日・日数・区分は固定せず、本人が毎月出す希望をもとに決める"], ["次回の更新", "1年ごとに更新する場合がある。更新しない場合は満了日の30日前までに伝える"], ["（見本）", "実際の画面には、働く場所、休憩、有給休暇、保険などの条件がすべて出ます"]] };
  const base = { start_on: st, end_on: en, due_on: D.periods[0].deadline, way: "screen", body, body_hash: "sample000000", method: null, has_file: true };
  D.ren = DEMO === "new" ? [] : [{ ...base, id: "r1", member_id: "s1", status: "waiting" }];
  D.con = [["s1", back, end, 41], ["s2", back, end, 41], ["s3", `${y}-10-01`, `${y + 1}-09-30`, 274]].map(([id, s, e, n]) => ({ id, hired_on: s, contract_start: s, contract_end: e, days_left: n }));
  D.body = body;
}
async function demoApi(a, b) {
  D ||= demoData(); if (!D.ren) demoRenew();
  const ren = D.ren.find((r) => r.id === b.id); const me = D.me.id, now = new Date().toISOString(), doc = D.docs.find((d) => d.id === b.id);
  switch (a) {
    case "home": return { me: D.me, today: D.today, periods: D.periods.map((p) => { const w = D.wishes.find((x) => x.member_id === me && x.month === p.month); return { ...p, days: w?.days, want_days: w?.want_days, wish_note: w?.note, submitted_at: w?.submitted_at }; }), notices: D.notices.filter((n) => n.targets.some((t) => t.member_id === me)).map((n) => ({ ...n, read_at: n.targets.find((t) => t.member_id === me).read ? now : null })), docs: D.docs.filter((d) => d.member_id === me), reports: D.reports.filter((r) => r.member_id === me) };
    case "k_names": return { names: D.members.filter((m) => m.role === "staff" && m.status === "active").map((m) => ({ id: m.id, name: m.name, set: m.id !== "s3" })) };
    case "k_login": location.search = "?demo=" + (b.admin ? "admin" : b.id === "s5" ? "new" : "1"); return new Promise(() => {});
    case "k_request": D.req = b.name || D.members.find((m) => m.id === b.id).name; return { claim: "x" };
    case "k_claim": return D.req ? { state: "pending", code: "4821", name: D.req } : { state: "gone" };
    case "a_k_req": return structuredClone({ requests: D.reqs ||= [{ id: "q1", type: "forgot", name: "見本 桜", code: "4821", created_at: now }], link: location.origin + "/staff?demo=first", set: ["s1", "s2", "s5"] });
    case "a_k_req_decide": D.reqs = D.reqs.filter((q) => q.id !== b.id); return {};
    case "a_k_add": { const id = "m" + Date.now(); D.members.push({ id, name: b.name, role: "staff", kind: b.kind, status: "active" }); return { member_id: id }; }
    case "s_home": case "a_s_home": if (!D.ros) { const mk = (m, live) => { const cells = {}, closed = []; daysOf(m).forEach((d) => { if (wday(m, d) === 1) return closed.push(d); const a = ["s1", "s2", "s3"], i = d % 3; (cells[a[i]] ||= {})[d] = "A"; (cells[a[(i + 1) % 3]] ||= {})[d] = d % 5 ? "C" : "D"; }); return { month: m, cells, closed, live, dirty: false, published_at: now }; }; D.ros = [mk(D.today.slice(0, 7), true), mk(D.m, DEMO !== "admin")]; }
      return structuredClone({ rosters: a === "s_home" ? D.ros.filter((r) => r.live) : D.ros, names: D.members.filter((x) => x.role === "staff") });
    case "a_s_save": { const x = D.ros.find((r) => r.month === b.month), v = { month: b.month, cells: b.cells, closed: b.closed, live: !!b.publish || !!x?.live, dirty: !b.publish, published_at: now }; x ? Object.assign(x, v) : D.ros.push(v); break; }
    case "a_s_hide": D.ros.find((r) => r.month === b.month).live = false; break;
    case "c_home": return { cards: D.cards.filter((c) => c.member_id === me), since: "2026-01" };
    case "a_c_home": return structuredClone({ cards: D.cards, saver: { paired: true, last_seen_at: now, note: null, wait: 0 } });
    case "c_start": D.ct = { id: "k" + Date.now(), member_id: me, month: b.month, sent_at: now, seen_at: null }; return { id: D.ct.id, urls: ["", ""] };
    case "c_done": D.cards = [D.ct, ...D.cards.filter((c) => c.month !== D.ct.month)]; break;
    case "a_c_view": D.cards.find((c) => c.id === b.id).seen_at = now; return { urls: [D.pic.replace(encodeURIComponent("入客表の写真"), encodeURIComponent("タイムカード 表")), D.pic.replace(encodeURIComponent("入客表の写真"), encodeURIComponent("タイムカード 裏"))] };
    case "a_c_remind": return { sent: 1 };
    case "r_home": return { renewals: D.ren.filter((r) => r.member_id === me) };
    case "a_r_home": return structuredClone({ renewals: D.ren, contracts: D.con });
    case "r_sign": case "r_photo_done": Object.assign(ren, { status: "signed", method: b.png ? "screen" : "paper", member_sign: b.png, signed_at: now }); break;
    case "r_talk": ren.status = "talk"; break;
    case "a_contract": { const c = D.con.find((x) => x.id === b.member_id), e = new Date(b.start_on + "T00:00:00Z"); e.setUTCFullYear(e.getUTCFullYear() + 1); e.setUTCDate(e.getUTCDate() - 1); const s = e.toISOString().slice(0, 10), v = { id: b.member_id, hired_on: b.hired_on, contract_start: b.start_on, contract_end: s, days_left: Math.round((Date.parse(s) - Date.parse(D.today)) / 864e5) }; c ? Object.assign(c, v) : D.con.push(v); break; }
    case "a_renew_draft": return { id: "r" + Date.now(), hash: "sample000000", way: "screen", body: { ...D.body, rows: D.body.rows.map(([k, v]) => [k, k === "氏名" ? nameOf(b.member_id) + " 様" : k === "時給" ? `平日 ${(+b.wage_weekday).toLocaleString()}円／土曜・日曜・祝日 ${(+b.wage_holiday).toLocaleString()}円` : v]) } };
    case "a_renew_send": D.ren.push({ ...D.ren[0], id: b.id, member_id: cur.member_id, status: "waiting", company_sign: b.png }); return { sent: b.notify ? 1 : 0 };
    case "a_renew_cancel": D.ren = D.ren.filter((r) => r !== ren); break;
    case "a_home": return structuredClone({ today: D.today, members: D.members, periods: D.periods, wishes: D.wishes, notices: D.notices, docs: D.docs, reports: D.reports, line: { connected: true, name: "見本アカウント", basic_id: "@sample", left: 186 } });
    case "shift_submit": D.wishes = D.wishes.filter((w) => w.member_id !== me); D.wishes.push({ member_id: me, month: b.month, days: b.days, want_days: b.want_days || null, note: b.note, submitted_at: now }); break;
    case "consent": D.me.e_delivery = b.value; break;
    case "doc_ack": doc.status = "done"; break;
    case "doc_posted": doc.status = "submitted"; break;
    case "doc_uploaded": doc.status = "submitted"; doc.file_name = b.name; break;
    case "a_member": Object.assign(D.members.find((m) => m.id === b.id), { status: b.status, ...(b.kind ? { kind: b.kind } : {}) }); return { sent: b.notify ? 1 : 0 };
    case "a_period": { const p = D.periods.find((x) => x.month === b.month); p ? Object.assign(p, { deadline: b.deadline, note: b.note, status: b.status }) : D.periods.unshift({ month: b.month, deadline: b.deadline, note: b.note, status: b.status }); break; }
    case "list": return { readings: [{ id: "p1", read_status: "ok", read_count: 1, reading: { visitors: 14, reservations: 14, staff: [{ name: "見本 桜", count: 9 }, { name: "見本 梅子", count: 11 }], sums: { ticket: 24400, other: 12400, all: 36800 }, receipts_sum: 24400, safe_100: 2000, safe_500: 1500, refund: 0, opened: ["カラー剤 1本"], unclear: [], alerts: [] } }] };
    case "report_start": D.tmp = { id: "p" + Date.now(), member_id: me, report_on: b.report_on, note: b.note, n: b.mimes.length, sent_at: now, seen_at: null }; return { id: D.tmp.id, urls: b.mimes };
    case "report_done": D.reports.unshift(D.tmp); break;
    case "a_report": D.reports.find((r) => r.id === b.id).seen_at = now; return { urls: [D.pic, D.pic] };
    case "a_report_delete": D.reports = D.reports.filter((r) => r.id !== b.id); break;
    case "a_remind": return { sent: 1 };
    case "a_notice": D.notices.unshift({ id: "n" + Date.now(), kind: b.kind, title: b.title, body: b.body, created_at: now, targets: b.to.map((x) => ({ member_id: x, read: false })) }); return { sent: b.notify ? b.to.length : 0 };
    case "a_doc_add": D.docs.push({ ...b, id: "d" + Date.now(), status: "waiting", file_name: b.way === "give" ? b.file_name : null }); return { sent: b.notify ? 1 : 0 };
    case "a_doc_status": doc.status = b.status; break;
    case "a_connect": return { name: "見本アカウント" };
  }
  return {};
}
boot().catch((e) => { app.innerHTML = `<h1>開けませんでした</h1><p>${esc(e.message)}</p><button class="main" onclick="location.reload()">もう一度開く</button>`; });
})();

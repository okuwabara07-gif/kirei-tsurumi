// 契約更新書：表示・手書き署名・控えPDF。app.js から使う
window.Renew = (() => {
  "use strict";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const jp = (t) => new Date(t).toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo", year: "numeric", month: "long", day: "numeric" });
  const doc = (b) => `<div class="paper"><h3>${esc(b.title)}</h3><p>${esc(b.lead)}</p><dl>${b.rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd class="pre">${esc(v)}</dd>`).join("")}</dl></div>`;
  const padHtml = (label) => `<div class="pad"><p><b>${label}</b></p><canvas aria-label="${label}"></canvas><button type="button" data-clear>書き直す</button></div>`;

  // 手書きの枠。返り値は、書いた画像を返す関数（未記入なら null）
  function pad(root) {
    const c = root.querySelector("canvas"), x = c.getContext("2d"), dpr = Math.min(devicePixelRatio || 1, 2);
    const w = c.clientWidth, h = c.clientHeight; c.width = w * dpr; c.height = h * dpr; x.scale(dpr, dpr);
    x.lineWidth = 3; x.lineCap = x.lineJoin = "round"; x.strokeStyle = "#111";
    let on = false, len = 0, p = null;
    const at = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    c.onpointerdown = (e) => { on = true; p = at(e); c.setPointerCapture(e.pointerId); x.beginPath(); x.arc(p[0], p[1], 1.5, 0, 7); x.fill(); e.preventDefault(); };
    c.onpointermove = (e) => { if (!on) return; for (const v of e.getCoalescedEvents?.() || [e]) { const q = at(v); x.beginPath(); x.moveTo(...p); x.lineTo(...q); x.stroke(); len += Math.hypot(q[0] - p[0], q[1] - p[1]); p = q; } };
    c.onpointerup = c.onpointercancel = () => (on = false);
    root.querySelector("[data-clear]").onclick = () => { x.clearRect(0, 0, w, h); len = 0; };
    return () => (len > 60 ? c.toDataURL("image/png") : null);
  }

  const load = (src) => new Promise((ok, ng) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ng; i.src = src; });
  // A4の控えPDF。文字を画像として置くので、どの端末で開いても同じ見た目になる
  async function pdf(r) {
    const W = 1240, H = 1754, M = 96, F = '"Hiragino Sans","Noto Sans JP","Noto Sans CJK JP",sans-serif', pages = [];
    let c, x, y;
    const page = () => { c = document.createElement("canvas"); c.width = W; c.height = H; x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, W, H); x.fillStyle = "#111"; x.textBaseline = "top"; y = M; pages.push(c); };
    const wrap = (t, w) => t.split("\n").flatMap((l) => { const o = []; let s = ""; for (const ch of l) { if (x.measureText(s + ch).width > w && !"、。）」".includes(ch)) { o.push(s); s = ch; } else s += ch; } return [...o, s]; });
    const font = (n, b) => (x.font = `${b ? "700 " : ""}${n}px ${F}`);
    page(); font(38, 1); x.fillText(r.body.title, (W - x.measureText(r.body.title).width) / 2, y); y += 76;
    font(23); for (const l of wrap(r.body.lead, W - M * 2)) { x.fillText(l, M, y); y += 36; } y += 14;
    const K = 250;
    for (const [k, v] of r.body.rows) {
      font(22, 1); const a = wrap(k, K - 28); font(22); const b = wrap(v, W - M * 2 - K - 32), h = Math.max(a.length, b.length) * 32 + 18;
      if (y + h > H - M - 30) { page(); }
      x.strokeStyle = "#888"; x.strokeRect(M, y, W - M * 2, h); x.fillStyle = "#f0f0f0"; x.fillRect(M + 1, y + 1, K - 1, h - 2); x.fillStyle = "#111";
      font(22, 1); a.forEach((l, i) => x.fillText(l, M + 14, y + 12 + i * 32)); font(22); b.forEach((l, i) => x.fillText(l, M + K + 16, y + 12 + i * 32)); y += h;
    }
    if (y + 400 > H - M) page(); y += 34;
    font(23); x.fillText("上の内容に合意し、双方が署名します。控えは双方が保管します。", M, y); y += 52;
    for (const [who, img, t] of [[r.body.company, r.company_sign, r.sent_at], ["本人", r.member_sign, r.signed_at]]) {
      x.strokeStyle = "#888"; x.strokeRect(M, y, W - M * 2, 138); font(22, 1); wrap(who, 330).forEach((l, i) => x.fillText(l, M + 14, y + 16 + i * 32));
      font(21); x.fillText(t ? jp(t) : "　　　年　　月　　日", M + 14, y + 96);
      if (img) { const i = await load(img), s = Math.min(600 / i.width, 122 / i.height); x.drawImage(i, M + 380, y + 8, i.width * s, i.height * s); } else { font(20); x.fillStyle = "#777"; x.fillText("署名", M + 380, y + 16); x.fillStyle = "#111"; }
      y += 152;
    }
    pages.forEach((p, i) => { const g = p.getContext("2d"); g.font = `18px ${F}`; g.fillStyle = "#666"; g.fillText(`文書番号 ${r.hash.slice(0, 12)}　${i + 1}／${pages.length}`, M, H - 60); });
    // 最小構成のPDFに、JPEGを1ページ1枚で入れる
    const enc = new TextEncoder(), parts = [], off = []; let len = 0;
    const put = (d) => { const u = typeof d === "string" ? enc.encode(d) : d; parts.push(u); len += u.length; };
    const obj = (n, f) => { off[n] = len; put(`${n} 0 obj\n`); f(); put("\nendobj\n"); };
    put("%PDF-1.4\n");
    obj(1, () => put("<</Type/Catalog/Pages 2 0 R>>")); obj(2, () => put(`<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ")}]>>`));
    pages.forEach((p, i) => {
      const n = 3 + i * 3, j = Uint8Array.from(atob(p.toDataURL("image/jpeg", 0.88).split(",")[1]), (q) => q.charCodeAt(0)), s = "q 595 0 0 842 0 0 cm /I Do Q";
      obj(n, () => put(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</XObject<</I ${n + 1} 0 R>>>>/Contents ${n + 2} 0 R>>`));
      obj(n + 1, () => { put(`<</Type/XObject/Subtype/Image/Width ${W}/Height ${H}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${j.length}>>stream\n`); put(j); put("\nendstream"); });
      obj(n + 2, () => put(`<</Length ${s.length}>>stream\n${s}\nendstream`));
    });
    const at = len, N = off.length; put(`xref\n0 ${N}\n0000000000 65535 f \n` + off.slice(1).map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("") + `trailer<</Size ${N}/Root 1 0 R>>\nstartxref\n${at}\n%%EOF`);
    return new Blob(parts, { type: "application/pdf" });
  }
  return { doc, pad, padHtml, pdf };
})();

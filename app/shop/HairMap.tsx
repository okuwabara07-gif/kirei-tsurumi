"use client";
import { useRef, useState } from "react";
import { HAIR_QUESTIONS, hairPoints, recommend, type Answers } from "@/lib/hair-match";
import { sellPrice, type StoreItem } from "@/lib/store-items";
import ItemPhoto from "./ItemPhoto";

type Pos = { x: number; y: number };
const pos = (p: { weight: number; soft: number }): Pos => ({ x: 6 + p.soft * 0.88, y: 6 + p.weight * 0.88 });

// 印どうしが重ならないよう、近いものだけ少し離す
function spread(ps: Pos[], fixed: Pos[], gap = 13): Pos[] {
  const out = ps.map((p) => ({ ...p }));
  for (let k = 0; k < 40; k++)
    out.forEach((p, i) => [...fixed.map((f) => ({ ...f, wide: 1.6 })), ...out.filter((_, j) => j !== i).map((o) => ({ ...o, wide: 1 }))].forEach((q) => {
      const dx = (p.x - q.x) / q.wide, dy = p.y - q.y, d = Math.hypot(dx, dy);
      if (d < gap) { const m = (gap - d) / 2, u = d || 1; p.x += (d ? dx / u : 1) * m; p.y += (d ? dy / u : i % 2 ? 1 : -1) * m; }
      p.x = Math.min(93, Math.max(7, p.x)); p.y = Math.min(90, Math.max(10, p.y));
    }));
  return out;
}

export default function HairMap({ items, qty, onPick }: { items: StoreItem[]; qty: Record<string, number>; onPick: (id: string) => void }) {
  const [a, setA] = useState<Answers>({});
  const [step, setStep] = useState(0);
  const top = useRef<HTMLDivElement>(null);
  const done = step >= HAIR_QUESTIONS.length;
  const q = HAIR_QUESTIONS[step];
  const go = (n: number) => { setStep(n); top.current?.scrollIntoView({ block: "nearest" }); };

  const placed = items.filter((i) => i.weight != null && i.soft != null);
  const pts = done ? hairPoints(a) : null;
  const recs = done ? recommend(items, a) : [];
  const now = pts && pos(pts.now), goalRaw = pts && pos(pts.goal);
  const goal = now && goalRaw && Math.hypot(now.x - goalRaw.x, now.y - goalRaw.y) < 20 ? spread([goalRaw], [now], 20)[0] : goalRaw;
  const onMap = recs.map((r, i) => ({ ...r, no: i + 1 })).filter((r) => r.item.weight != null && r.item.soft != null);
  const spots = now && goal ? spread(onMap.map((r) => pos({ weight: r.item.weight!, soft: r.item.soft! })), [now, goal]) : [];

  return (
    <section ref={top} aria-label="髪の状態からおすすめを見る" style={{ background: "#fff", border: "1.5px solid #9C7E5C", borderRadius: 14, padding: 16, scrollMarginTop: 80 }}>
      <h2 style={{ fontFamily: "'Shippori Mincho', serif", fontSize: 22, fontWeight: 600, color: "#3A302A", lineHeight: 1.4 }}><span style={{ display: "inline-block" }}>髪の状態から</span><span style={{ display: "inline-block" }}>おすすめを見る</span></h2>
      {!done ? (
        <div data-q={q.id}>
          <p style={{ fontSize: 16, color: "#6F655D", marginTop: 4 }}>質問 {step + 1} / {HAIR_QUESTIONS.length}</p>
          <h3 style={{ fontSize: 19, fontWeight: 700, margin: "6px 0 10px" }}>{q.text}</h3>
          <div style={{ display: "grid", gridTemplateColumns: q.choices.length === 3 ? "1fr 1fr 1fr" : "1fr 1fr", gap: 8 }}>
            {q.choices.map(([id, label]) => (
              <button key={id} type="button" aria-pressed={a[q.id] === id} onClick={() => { setA({ ...a, [q.id]: id }); go(step + 1); }}
                style={{ minHeight: 52, padding: "6px 8px", borderRadius: 10, fontSize: 17, lineHeight: 1.35, border: "1.5px solid #9C7E5C", background: a[q.id] === id ? "#3A302A" : "#FBF8F1", color: a[q.id] === id ? "#fff" : "#3A302A", fontWeight: 600 }}>{label}</button>
            ))}
          </div>
          {step > 0 && <button type="button" onClick={() => go(step - 1)} style={link}>1つ前に戻る</button>}
        </div>
      ) : (
        <div data-result>
          <div style={{ textAlign: "center", fontSize: 16, color: "#6F655D", marginTop: 8 }}>軽い</div>
          <div role="img" aria-label={`マップ。今の髪から、なりたい仕上がりの方向と、おすすめ${onMap.length}商品の位置を示しています`}
            style={{ position: "relative", width: "100%", aspectRatio: "1 / 1", background: "#FBF8F1", borderRadius: 10, border: "1px solid #e6e1d6", overflow: "hidden" }}>
            <div style={{ position: "absolute", left: 0, right: 0, top: "50%", borderTop: "1px solid #dcd3c4" }} />
            <div style={{ position: "absolute", top: 0, bottom: 0, left: "50%", borderLeft: "1px solid #dcd3c4" }} />
            <span style={{ position: "absolute", left: 6, bottom: 4, fontSize: 16, color: "#6F655D" }}>ハリ・コシ</span>
            <span style={{ position: "absolute", right: 6, bottom: 4, fontSize: 16, color: "#6F655D" }}>やわらかい</span>
            {placed.map((i) => { const p = pos({ weight: i.weight!, soft: i.soft! }); return <span key={i.id} style={{ position: "absolute", left: `${p.x}%`, top: `${p.y}%`, width: 8, height: 8, margin: -4, borderRadius: 4, background: "#d3c2a8" }} />; })}
            <svg viewBox="0 0 100 100" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} aria-hidden>
              <defs><marker id="hm-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L8 4L0 8z" fill="#B8443A" /></marker></defs>
              {now && goal && (() => { const d = Math.hypot(goal.x - now.x, goal.y - now.y) || 1, ux = (goal.x - now.x) / d, uy = (goal.y - now.y) / d; return <line x1={now.x + ux * 6} y1={now.y + uy * 5} x2={goal.x - ux * 7} y2={goal.y - uy * 6} stroke="#B8443A" strokeWidth="1.2" strokeDasharray="2.5 1.5" markerEnd="url(#hm-arrow)" />; })()}
            </svg>
            {now && <span style={{ ...pill(now), background: "#3A302A", color: "#fff" }}>今の髪</span>}
            {goal && <span style={{ ...pill(goal), background: "#fff", color: "#B8443A", border: "2px solid #B8443A" }}>なりたい</span>}
            {onMap.map((r, k) => <span key={r.item.id} style={{ position: "absolute", left: `${spots[k].x}%`, top: `${spots[k].y}%`, transform: "translate(-50%,-50%)", width: 34, height: 34, borderRadius: 17, background: "#B8443A", color: "#fff", fontSize: 18, fontWeight: 700, display: "grid", placeItems: "center", border: "2px solid #fff" }}>{r.no}</span>)}
          </div>
          <div style={{ textAlign: "center", fontSize: 16, color: "#6F655D" }}>しっとり</div>

          <h3 style={{ fontSize: 19, fontWeight: 700, margin: "12px 0 8px" }}>あなたへのおすすめ</h3>
          <ol style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 10 }}>
            {recs.map(({ item, why }, k) => (
              <li key={item.id} data-rec={item.id} style={{ borderTop: "1px solid #e6e1d6", paddingTop: 10 }}>
                <div style={{ display: "flex", gap: 10 }}>
                  <ItemPhoto item={item} />
                  <div style={{ minWidth: 0 }}>
                    <p style={{ fontWeight: 700, lineHeight: 1.45 }}><span style={{ color: "#B8443A" }}>{k + 1}.</span> {item.name}</p>
                    <p style={{ fontSize: 16, color: "#5F544B", lineHeight: 1.5 }}>{why}</p>
                  </div>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginTop: 6 }}>
                  <b style={{ fontSize: 22, color: item.discount ? "#B8443A" : "#2B2622" }}>{sellPrice(item).toLocaleString("ja-JP")}円</b>
                  <button type="button" disabled={!!qty[item.id]} onClick={() => onPick(item.id)} aria-label={`${item.name}を選ぶ`}
                    style={{ minHeight: 48, minWidth: 108, borderRadius: 10, fontSize: 18, fontWeight: 700, background: qty[item.id] ? "#EFE8DB" : "#3A302A", color: qty[item.id] ? "#3A302A" : "#fff" }}>{qty[item.id] ? "選択中" : "選ぶ"}</button>
                </div>
              </li>
            ))}
          </ol>
          <p style={{ fontSize: 16, color: "#6F655D", marginTop: 10 }}>位置とおすすめは当店の目安です。迷ったときは、スタッフにご相談ください。</p>
          <button type="button" onClick={() => { setA({}); go(0); }} style={link}>もう一度選び直す</button>
        </div>
      )}
    </section>
  );
}
const link = { minHeight: 44, marginTop: 8, padding: 0, background: "none", color: "#3A302A", fontSize: 16, textDecoration: "underline" } as const;
const pill = (p: Pos) => ({ position: "absolute", left: `${p.x}%`, top: `${p.y}%`, transform: `translate(${p.x < 14 ? -25 : p.x > 86 ? -75 : -50}%,-50%)`, fontSize: 16, fontWeight: 700, lineHeight: 1.2, padding: "4px 8px", borderRadius: 14, whiteSpace: "nowrap" }) as const;

"use client";
import { useState } from "react";

// 写真のポジショニングマップ＋口コミランキング（soccer-selection.jp と同じ形）
export type MapItem = {
  key: string;
  brand: string; // ブランド名は文字で表示（ロゴは使わない）
  model: string;
  price: number | null;
  rating: number | null;
  reviews: number;
  axisB: number; // 2つ目の地図の横軸（0〜1、編集部の目安）
  image: string | null; // API の画像URLをそのまま表示（保存・加工しない）
  url: string;
};

export type AxisB = { tab: string; left: string; right: string; note: string };

const yen = (n: number) => `¥${n.toLocaleString("ja-JP")}`;
const FEW = 5;

export default function PositionMap({ items, title, axisB, color = "#7a5c45", listTitle = "口コミランキング", listNote }: {
  items: MapItem[]; title: string; axisB: AxisB; color?: string; listTitle?: string; listNote?: string;
}) {
  const [axis, setAxis] = useState<"A" | "B">("A");
  const prices = items.map((i) => i.price).filter((p): p is number => p != null);
  const lo = Math.min(...prices), hi = Math.max(...prices);
  const px = (p: number | null) => (p == null || hi === lo ? 0.5 : (p - lo) / (hi - lo));
  const pts = items.map((i) => {
    if (axis === "A") {
      const few = i.reviews < FEW || i.rating == null;
      const y = few ? 0.88 : 1 - Math.min(1, Math.max(0, ((i.rating ?? 3.5) - 3.5) / 1.5)) * 0.8 - 0.05;
      return { ...i, x: 0.08 + px(i.price) * 0.84, y, few };
    }
    return { ...i, x: 0.08 + i.axisB * 0.84, y: 0.92 - px(i.price) * 0.84, few: false };
  });
  const L = axis === "A"
    ? ["安い", "高い", "口コミ評価が高い", "口コミが少ない", "横＝最安値　縦＝口コミ平均（楽天・Yahoo!の実データ）"]
    : [axisB.left, axisB.right, "高い", "安い", axisB.note];

  return (
    <section style={{ background: "#fff", border: "1px solid #ece7e1", borderRadius: 14, padding: 14, margin: "0 0 18px" }}>
      <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 8 }}>{title}</div>
      <div style={{ display: "flex", gap: 4, background: "#f6f2ee", padding: 4, borderRadius: 10, marginBottom: 6 }}>
        {(["A", "B"] as const).map((a) => (
          <button key={a} onClick={() => setAxis(a)}
            style={{ flex: 1, padding: 8, borderRadius: 8, border: "none", fontWeight: 700, fontSize: 13, cursor: "pointer",
              background: axis === a ? color : "transparent", color: axis === a ? "#fff" : "#8a8079" }}>
            {a === "A" ? "価格×口コミ" : axisB.tab}
          </button>
        ))}
      </div>
      <p style={{ fontSize: 11, color: "#8a8079", margin: "0 0 6px" }}>{L[4]}</p>
      <div style={{ position: "relative", width: "100%", aspectRatio: "1 / 1", background: "#fff", borderRadius: 10, border: "1px solid #ece7e1", overflow: "hidden" }}>
        <div style={{ position: "absolute", left: 0, right: 0, top: "50%", borderTop: "1px solid #d8d0c8" }} />
        <div style={{ position: "absolute", top: 0, bottom: 0, left: "50%", borderLeft: "1px solid #d8d0c8" }} />
        <span style={{ position: "absolute", left: 6, bottom: 4, fontSize: 11, color: "#8a8079" }}>{L[0]}</span>
        <span style={{ position: "absolute", right: 6, bottom: 4, fontSize: 11, color: "#8a8079" }}>{L[1]}</span>
        <span style={{ position: "absolute", left: "51%", top: 4, fontSize: 11, color: "#8a8079" }}>{L[2]}</span>
        <span style={{ position: "absolute", left: "51%", bottom: 20, fontSize: 11, color: "#8a8079" }}>{L[3]}</span>
        {pts.map((p) => (
          <a key={p.key} href={`#pm-${p.key}`}
            style={{ position: "absolute", left: `${p.x * 100}%`, top: `${p.y * 100}%`, transform: "translate(-50%,-50%)", width: 76, textAlign: "center", textDecoration: "none", color: "#2b2420" }}>
            <span style={{ display: "block", width: 54, height: 54, margin: "0 auto", borderRadius: 10, background: "#fff", border: p.few ? "2px dashed #c9bfb5" : `2px solid ${color}`, overflow: "hidden" }}>
              {p.image && <img src={p.image} alt={`${p.brand} ${p.model}`} style={{ width: "100%", height: "100%", objectFit: "contain" }} />}
            </span>
            <span style={{ display: "block", fontSize: 10, fontWeight: 700, lineHeight: 1.2, marginTop: 2, background: "rgba(255,255,255,.85)" }}>{p.brand}</span>
            {p.price != null && <span style={{ display: "block", fontSize: 10, lineHeight: 1.2, background: "rgba(255,255,255,.85)" }}>{yen(p.price)}</span>}
          </a>
        ))}
      </div>
      <h2 style={{ fontSize: 16, fontWeight: 700, margin: "16px 0 2px" }}>{listTitle}</h2>
      {listNote && <p style={{ fontSize: 11, color: "#8a8079", margin: 0 }}>{listNote}</p>}
      <ol style={{ listStyle: "none", padding: 0, margin: "10px 0 0", display: "grid", gap: 8 }}>
        {items.map((p, i) => (
          <li key={p.key} id={`pm-${p.key}`}>
            <a href={p.url} target="_blank" rel="nofollow sponsored noopener"
              style={{ display: "flex", gap: 10, alignItems: "center", padding: 10, border: "1px solid #ece7e1", borderRadius: 10, textDecoration: "none", color: "inherit", background: "#fcfaf8" }}>
              <span style={{ width: 24, height: 24, borderRadius: 999, display: "grid", placeItems: "center", background: color, color: "#fff", fontWeight: 700, fontSize: 12, flexShrink: 0 }}>{i + 1}</span>
              {p.image && <img src={p.image} alt="" width={48} height={48} style={{ objectFit: "contain", background: "#fff", borderRadius: 6, flexShrink: 0 }} />}
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 13, fontWeight: 700 }}>{p.brand} {p.model}</span>
                <span style={{ display: "block", fontSize: 11, color: "#8a8079" }}>
                  {p.rating != null && p.reviews > 0 ? `口コミ★${p.rating.toFixed(1)}（${p.reviews.toLocaleString("ja-JP")}件）` : "口コミはまだありません"}
                  {p.reviews > 0 && p.reviews < FEW ? "・件数が少なめ" : ""}
                </span>
              </span>
              <span style={{ textAlign: "right" }}>
                <span style={{ display: "block", fontSize: 15, fontWeight: 800 }}>{p.price != null ? `${yen(p.price)}〜` : "—"}</span>
                <span style={{ display: "block", fontSize: 11, color, fontWeight: 700 }}>最安値で買う →</span>
              </span>
            </a>
          </li>
        ))}
      </ol>
    </section>
  );
}

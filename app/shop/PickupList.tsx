"use client";
import { useMemo, useState } from "react";
import { SALON } from "@/lib/salon";
import { STORE_BRANDS, WORRIES, DISCOUNT_PERCENT, salePrice, type WorryId } from "@/lib/store-items";

const yen = (n: number) => `${n.toLocaleString("ja-JP")}円`;
const LINE_ID = SALON.line.split("/").pop() ?? "";
const MAX = 5;

export default function PickupList() {
  const [worry, setWorry] = useState<WorryId | "all">("all");
  const [qty, setQty] = useState<Record<string, number>>({});
  const change = (id: string, d: number) => setQty((q) => ({ ...q, [id]: Math.min(MAX, Math.max(0, (q[id] ?? 0) + d)) }));

  const picked = useMemo(() => STORE_BRANDS.flatMap((b) => b.items).filter((i) => (qty[i.id] ?? 0) > 0), [qty]);
  const count = picked.reduce((s, i) => s + qty[i.id], 0);
  const total = picked.reduce((s, i) => s + salePrice(i.price) * qty[i.id], 0);
  const text = ["【商品の取り置き希望】", ...picked.map((i) => `・${i.name} ${i.volume} × ${qty[i.id]}`), `合計 ${yen(total)}（税込・${DISCOUNT_PERCENT}%オフ後）`, "", "お名前：", "受け取り希望日："].join("\n");
  const href = `https://line.me/R/oaMessage/${encodeURIComponent(LINE_ID)}/?${encodeURIComponent(text)}`;

  const chip = (id: WorryId | "all", label: string) => (
    <button key={id} type="button" aria-pressed={worry === id} onClick={() => setWorry(id)}
      style={{ minHeight: 44, padding: "0 16px", borderRadius: 22, fontSize: 16, border: "1.5px solid #9C7E5C", background: worry === id ? "#3A302A" : "#fff", color: worry === id ? "#fff" : "#3A302A", fontWeight: worry === id ? 700 : 500 }}>{label}</button>
  );

  return (
    <>
      <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 10 }}>お悩みで絞り込む</h2>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {chip("all", "すべて")}
        {WORRIES.map((w) => chip(w.id, w.label))}
      </div>

      {STORE_BRANDS.map((b) => {
        const items = b.items.filter((i) => worry === "all" || i.worries.includes(worry));
        if (!items.length) return null;
        return (
          <section key={b.brand} style={{ marginTop: 32 }}>
            <h2 style={{ fontFamily: "'Shippori Mincho', serif", fontSize: 22, fontWeight: 600, color: "#3A302A", lineHeight: 1.4 }}>{b.brand}</h2>
            <p style={{ fontSize: 16, color: "#6F655D" }}>{b.maker}</p>
            <ul style={{ listStyle: "none", padding: 0, margin: "10px 0 0", display: "grid", gap: 12 }}>
              {items.map((i) => {
                const n = qty[i.id] ?? 0;
                return (
                  <li key={i.id} data-item={i.id} style={{ background: "#fff", border: `1.5px solid ${n ? "#3A302A" : "#e6e1d6"}`, borderRadius: 14, padding: 16 }}>
                    <h3 style={{ fontSize: 19, fontWeight: 700, lineHeight: 1.45 }}>{i.name}<span style={{ fontSize: 16, fontWeight: 400, color: "#6F655D", marginLeft: 8, whiteSpace: "nowrap" }}>{i.volume}</span></h3>
                    {i.quasiDrug && <p style={{ fontSize: 16, color: "#3A302A", fontWeight: 700 }}>医薬部外品</p>}
                    <p style={{ fontSize: 17, marginTop: 4 }}><b>こんな方に：</b>{i.target}</p>
                    <p style={{ fontSize: 16, color: "#5F544B" }}>{i.point}</p>
                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: 10, marginTop: 10 }}>
                      <p style={{ lineHeight: 1.3 }}>
                        <span style={{ fontSize: 16, color: "#6F655D" }}>通常 <s>{yen(i.price)}</s></span><br />
                        <b style={{ fontSize: 26, color: "#B8443A" }}>{yen(salePrice(i.price))}</b>
                      </p>
                      {n === 0 ? (
                        <button type="button" onClick={() => change(i.id, 1)} aria-label={`${i.name}を選ぶ`}
                          style={{ minHeight: 48, minWidth: 108, borderRadius: 10, background: "#3A302A", color: "#fff", fontSize: 18, fontWeight: 700 }}>選ぶ</button>
                      ) : (
                        <div role="group" aria-label={`${i.name}の個数`} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <button type="button" onClick={() => change(i.id, -1)} aria-label="1つ減らす" style={step}>−</button>
                          <span aria-live="polite" style={{ minWidth: 44, textAlign: "center", fontSize: 19, fontWeight: 700 }}>{n}個</span>
                          <button type="button" onClick={() => change(i.id, 1)} disabled={n >= MAX} aria-label="1つ増やす" style={{ ...step, opacity: n >= MAX ? 0.35 : 1 }}>＋</button>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}

      {count > 0 && (
        <div data-bar style={{ position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 60, background: "#fff", borderTop: "1px solid #e6e1d6", boxShadow: "0 -4px 16px rgba(43,38,34,.12)", padding: "10px 16px calc(12px + env(safe-area-inset-bottom))" }}>
          <div style={{ maxWidth: 720, margin: "0 auto" }}>
            <p style={{ display: "flex", justifyContent: "space-between", fontSize: 18, marginBottom: 8 }}><span>{count}点</span><b>合計 {yen(total)}（税込）</b></p>
            <a data-send href={href} style={{ display: "grid", placeItems: "center", minHeight: 54, borderRadius: 12, background: "#06793A", color: "#fff", fontSize: 19, fontWeight: 700, textDecoration: "none" }}>LINEで取り置きを頼む</a>
          </div>
        </div>
      )}
    </>
  );
}
const step = { width: 48, height: 48, borderRadius: 10, border: "1.5px solid #3A302A", background: "#fff", color: "#3A302A", fontSize: 24, fontWeight: 700, lineHeight: 1 } as const;

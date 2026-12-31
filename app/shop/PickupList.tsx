"use client";
import { useMemo, useState } from "react";
import { SALON } from "@/lib/salon";
import { WORRIES, FINISHES, PRICES, PRICE_LABEL, sellPrice, type StoreItem } from "@/lib/store-items";
import HairMap from "./HairMap";
import ItemPhoto from "./ItemPhoto";

const yen = (n: number) => `${n.toLocaleString("ja-JP")}円`;
const LINE_ID = SALON.line.split("/").pop() ?? "";
const MAX = 5;

export default function PickupList({ items }: { items: StoreItem[] }) {
  const sections = useMemo(() => [...new Set(items.map((i) => i.section))].map((name) => ({ name, items: items.filter((i) => i.section === name) })), [items]);
  const inPrice = (i: StoreItem, id: string) => PRICES.some((p) => p.id === id && sellPrice(i) >= p.min && sellPrice(i) <= p.max);
  const ways = [
    { key: "worry", label: "悩み", options: WORRIES.filter((w) => items.some((i) => i.worries.includes(w.id))) },
    { key: "finish", label: "仕上がり", options: FINISHES.filter((f) => items.some((i) => i.finish.includes(f.id))) },
    { key: "price", label: "価格", options: PRICES.filter((p) => items.some((i) => inPrice(i, p.id))) },
  ] as const;
  type Way = (typeof ways)[number]["key"];
  const [way, setWay] = useState<Way>("worry");
  const [sel, setSel] = useState<Record<Way, string>>({ worry: "", finish: "", price: "" });
  const match = (i: StoreItem) => (!sel.worry || i.worries.includes(sel.worry)) && (!sel.finish || i.finish.includes(sel.finish)) && (!sel.price || inPrice(i, sel.price));
  const hits = items.filter(match).length;
  const chosen = ways.flatMap((w) => w.options.filter((o) => o.id === sel[w.key]).map((o) => o.label));
  const [qty, setQty] = useState<Record<string, number>>({});
  const change = (id: string, d: number) => setQty((q) => ({ ...q, [id]: Math.min(MAX, Math.max(0, (q[id] ?? 0) + d)) }));

  const picked = useMemo(() => items.filter((i) => (qty[i.id] ?? 0) > 0), [items, qty]);
  const count = picked.reduce((s, i) => s + qty[i.id], 0);
  const total = picked.reduce((s, i) => s + sellPrice(i) * qty[i.id], 0);
  const text = ["【商品の取り置き希望】", ...picked.map((i) => `・${[i.name, i.volume].filter(Boolean).join(" ")} × ${qty[i.id]}`), `合計 ${yen(total)}（税込）`, "", "お名前：", "受け取り希望日："].join("\n");
  const href = `https://line.me/R/oaMessage/${encodeURIComponent(LINE_ID)}/?${encodeURIComponent(text)}`;

  return (
    <>
      <HairMap items={items} qty={qty} onPick={(id) => change(id, 1)} />

      <h2 style={{ fontFamily: "'Shippori Mincho', serif", fontSize: 22, fontWeight: 600, color: "#3A302A", margin: "32px 0 10px" }}>商品を探す</h2>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.15fr 1fr", gap: 6 }}>
        {ways.map((w) => (
          <button key={w.key} type="button" data-way={w.key} aria-pressed={way === w.key} onClick={() => setWay(w.key)}
            style={{ minHeight: 60, padding: "6px 2px", borderRadius: 10, fontSize: 17, lineHeight: 1.3, fontWeight: 700, border: "1.5px solid #3A302A", background: way === w.key ? "#3A302A" : "#fff", color: way === w.key ? "#fff" : "#3A302A" }}>
            {w.label}{sel[w.key] && " ✓"}<br /><span style={{ fontSize: 16, fontWeight: 500 }}>から探す</span>
          </button>
        ))}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
        {ways.find((w) => w.key === way)!.options.map((o) => {
          const on = sel[way] === o.id;
          return <button key={o.id} type="button" data-opt={o.id} aria-pressed={on} onClick={() => setSel({ ...sel, [way]: on ? "" : o.id })}
            style={{ minHeight: 46, padding: "0 16px", borderRadius: 23, fontSize: 17, border: "1.5px solid #9C7E5C", background: on ? "#3A302A" : "#fff", color: on ? "#fff" : "#3A302A", fontWeight: on ? 700 : 500 }}>{o.label}</button>;
        })}
      </div>
      {chosen.length > 0 && (
        <p aria-live="polite" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0 14px", marginTop: 10 }}>
          <span><b>{chosen.join("＋")}</b>：<span style={{ whiteSpace: "nowrap" }}>{hits}商品</span></span>
          <button type="button" onClick={() => setSel({ worry: "", finish: "", price: "" })} style={{ minHeight: 44, padding: 0, background: "none", color: "#3A302A", fontSize: 16, textDecoration: "underline" }}>条件を消す</button>
        </p>
      )}
      {hits === 0 && <p style={{ marginTop: 14, padding: 16, background: "#fff", borderRadius: 12 }}>{items.length ? "この組み合わせに合う商品はありません。条件を1つ減らしてお試しください。" : "商品を準備しています。"}</p>}

      {sections.map((b) => {
        const shown = b.items.filter(match);
        if (sel.price) shown.sort((x, y) => sellPrice(x) - sellPrice(y));
        if (!shown.length) return null;
        return (
          <section key={b.name} style={{ marginTop: 32 }}>
            <h2 style={{ fontFamily: "'Shippori Mincho', serif", fontSize: 22, fontWeight: 600, color: "#3A302A", lineHeight: 1.4 }}>{b.name}</h2>
            {new Set(b.items.map((i) => i.maker)).size === 1 && <p style={{ fontSize: 16, color: "#6F655D" }}>{b.items[0].maker}</p>}
            <ul style={{ listStyle: "none", padding: 0, margin: "10px 0 0", display: "grid", gap: 12 }}>
              {shown.map((i) => {
                const n = qty[i.id] ?? 0;
                return (
                  <li key={i.id} data-item={i.id} style={{ background: "#fff", border: `1.5px solid ${n ? "#3A302A" : "#e6e1d6"}`, borderRadius: 14, padding: 16 }}>
                    <div style={{ display: "flex", gap: 12, marginBottom: 6 }}>
                    <ItemPhoto item={i} />
                    <div style={{ minWidth: 0 }}>
                    <h3 style={{ fontSize: 19, fontWeight: 700, lineHeight: 1.45 }}>{i.name}<span style={{ fontSize: 16, fontWeight: 400, color: "#6F655D", marginLeft: 8, whiteSpace: "nowrap" }}>{i.volume}</span></h3>
                    {(i.inUse || i.stock === "order") && (
                      <p style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
                        {i.inUse && <span style={{ ...tag, background: "#3A302A", color: "#fff" }}>サロンで使用中</span>}
                        {i.stock === "order" && <span style={{ ...tag, border: "1px solid #9C7E5C", color: "#6d5436" }}>お取り寄せ</span>}
                      </p>
                    )}
                    {i.quasiDrug && <p style={{ fontSize: 16, color: "#3A302A", fontWeight: 700 }}>医薬部外品</p>}
                    </div>
                    </div>
                    <p style={{ fontSize: 17, marginTop: 4 }}><b>こんな方に：</b>{i.target}</p>
                    <p style={{ fontSize: 16, color: "#5F544B" }}>{i.point}</p>
                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: 10, marginTop: 10 }}>
                      <p style={{ lineHeight: 1.3 }}>
                        <span style={{ fontSize: 16, color: "#6F655D" }}>{PRICE_LABEL[i.priceKind]}{i.discount && <> <s>{yen(i.price)}</s></>}</span><br />
                        <b style={{ fontSize: 26, color: i.discount ? "#B8443A" : "#2B2622" }}>{yen(sellPrice(i))}</b>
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
const tag = { fontSize: 16, fontWeight: 700, lineHeight: 1.3, padding: "3px 10px", borderRadius: 6 } as const;
const step = { width: 48, height: 48, borderRadius: 10, border: "1.5px solid #3A302A", background: "#fff", color: "#3A302A", fontSize: 24, fontWeight: 700, lineHeight: 1 } as const;

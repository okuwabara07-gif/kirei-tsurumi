import { pageMeta, breadcrumbJsonLd } from "@/lib/seo";
import { SALON } from "@/lib/salon";
import { DISCOUNT_PERCENT } from "@/lib/store-items";
import JsonLd from "@/components/JsonLd";
import PickupList from "./PickupList";

export const metadata = pageMeta(
  "/shop",
  `ヘアケア商品 全品${DISCOUNT_PERCENT}%オフ（店頭受け取り）｜キレイ鶴見店`,
  `キレイ鶴見店で取り扱うヘアケア商品の一覧。全品${DISCOUNT_PERCENT}%オフ、店頭受け取りのみ。LINEで取り置きを頼んで、鶴見駅徒歩4分の店頭でお支払い・お受け取り。`
);

const steps = [
  ["商品を選ぶ", "ほしい商品の「選ぶ」を押します。"],
  ["LINEで送る", "選んだ商品が入力された状態でLINEが開くので、そのまま送信します。"],
  ["店からの返信を待つ", "在庫と、お受け取りできる日をお知らせします。"],
  ["店頭で受け取る", "お支払いはご来店のときです。"],
];

export default function ShopPage() {
  return (
    <div className="shop" style={{ maxWidth: 720, margin: "0 auto", padding: "28px 16px 160px", background: "#FBF8F1", fontSize: 18, lineHeight: 1.7, color: "#2B2622" }}>
      <style>{`.shop *{box-sizing:border-box;margin:0}.shop button{border:0;font-family:inherit;cursor:pointer}`}</style>
      <JsonLd data={breadcrumbJsonLd([{ name: "ホーム", path: "/" }, { name: "ヘアケア商品", path: "/shop" }])} />
      <h1 style={{ fontFamily: "'Shippori Mincho', serif", fontSize: 28, lineHeight: 1.4, fontWeight: 600, color: "#3A302A" }}>ヘアケア商品</h1>
      <p style={{ marginTop: 14, background: "#3A302A", color: "#fff", borderRadius: 12, padding: "14px 18px", fontWeight: 700, fontSize: 22, lineHeight: 1.45 }}>
        全品{DISCOUNT_PERCENT}%オフ
        <span style={{ display: "block", fontSize: 17, fontWeight: 500 }}>店頭でのお受け取りのみ（配送はしていません）</span>
      </p>

      <ol style={{ margin: "22px 0 30px", padding: 0, listStyle: "none", display: "grid", gap: 10 }}>
        {steps.map(([t, d], i) => (
          <li key={t} style={{ display: "flex", gap: 12 }}>
            <span aria-hidden style={{ flex: "none", width: 30, height: 30, marginTop: 1, borderRadius: 15, border: "1.5px solid #9C7E5C", color: "#3A302A", fontSize: 16, fontWeight: 700, display: "grid", placeItems: "center", lineHeight: 1 }}>{i + 1}</span>
            <span><b>{t}</b><br /><span style={{ fontSize: 16, color: "#5F544B" }}>{d}</span></span>
          </li>
        ))}
      </ol>

      <PickupList />

      <section style={{ marginTop: 36, paddingTop: 20, borderTop: "1px solid #e6e1d6", fontSize: 16, color: "#5F544B" }}>
        <h2 style={{ fontSize: 18, fontWeight: 700, color: "#2B2622", marginBottom: 8 }}>お受け取りについて</h2>
        <p>場所：{SALON.name}（{SALON.address}）<br />{SALON.access}<br />営業時間：{SALON.hours}・{SALON.holiday}</p>
        <p style={{ marginTop: 10 }}>お支払い：現金・クレジットカード・PayPay（ご来店のとき）</p>
        <p style={{ marginTop: 10 }}>価格はすべて税込です。割引前の価格は、当店の店頭での通常価格です。在庫がない場合は、LINEでお知らせします。ほかの特典との併用は、店頭でご確認ください。</p>
        <p style={{ marginTop: 14 }}><a href={SALON.mapLink} target="_blank" rel="noopener" style={{ color: "#3A302A", textDecoration: "underline", display: "inline-block", padding: "10px 0" }}>地図を開く</a></p>
      </section>
    </div>
  );
}

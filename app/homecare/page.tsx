import type { Metadata } from "next";
import PositionMap from "@/components/PositionMap";
import { shiragaItems, SHIRAGA_AXIS_B } from "@/lib/shiraga";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: { absolute: "白髪ケアのホームケア比較マップ｜鶴見の白髪染め専門店 キレイ鶴見店" },
  description: "サロンとサロンの間のホームケアに。白髪ケア商品を、楽天市場・Yahoo!ショッピングの最安値と口コミでポジショニングマップとランキングにまとめました。",
  alternates: { canonical: "https://kirei-tsurumi.com/homecare" },
};

export default async function HomecarePage() {
  const items = await shiragaItems();
  const when = new Date().toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
  return (
    <div style={{ maxWidth: 560, margin: "0 auto", padding: "3rem 1rem" }}>
      <p style={{ fontSize: 11, color: "#888", letterSpacing: "0.12em", margin: 0 }}>PR・HOME CARE</p>
      <h1 style={{ fontSize: 22, fontWeight: 600, margin: "6px 0 8px" }}>ホームケア比較マップ</h1>
      <p style={{ fontSize: 14, color: "#666", lineHeight: 1.8, margin: "0 0 18px" }}>
        サロンとサロンの間のホームケア用に、市販の白髪ケア商品を価格と口コミで並べました。買いたい時に、最安値のショップへ。色選びや使い方に迷ったら、ご来店時にお気軽にご相談ください。
      </p>
      {items.length ? (
        <PositionMap items={items} title="白髪ケアのポジショニングマップ" axisB={SHIRAGA_AXIS_B} color="#111111"
          listNote={`楽天市場・Yahoo!ショッピングの口コミ平均と件数で順位をつけています（件数が少ない商品は控えめに評価）。${when}時点。`} />
      ) : (
        <p style={{ fontSize: 14 }}>価格を取得できませんでした。少し時間をおいて開き直してください。</p>
      )}
      <p style={{ fontSize: 11, color: "#888", lineHeight: 1.7 }}>
        ※価格・口コミは楽天市場・Yahoo!ショッピングの公式APIから取得し、約1時間ごとに更新しています。価格は税込の商品本体価格（色や容量で異なります）で、送料は含みません。染め方の分類は編集部の目安で、効果を示すものではありません。当店の施術・販売商品とは関係ありません。商品画像は各ショップの画像を表示しています。本ページはアフィリエイトプログラムを利用しています（PR）。
      </p>
    </div>
  );
}

// 白髪ケアのポジショニングマップ用データ（aokae.net / kirei-tsurumi.com 共通）
// 価格・口コミは楽天市場・Yahoo!ショッピングの公式APIの実データ。axisB は染め方の目安（編集部）。
import { compare, reviewScore } from "@/lib/shop";
import type { MapItem } from "@/components/PositionMap";

const NG = ["キャップ", "手袋", "コーム", "ブラシ", "ケープ", "空容器", "サンプル", "お試し"];

export const SHIRAGA_MODELS = [
  { key: "rishiri-cs", brand: "利尻", model: "カラーシャンプー", q: "利尻カラーシャンプー", axisB: 0.06 },
  { key: "rishiri-tr", brand: "利尻", model: "ヘアカラートリートメント", q: "利尻ヘアカラートリートメント", axisB: 0.16 },
  { key: "lplp", brand: "ルプルプ", model: "ヘアカラートリートメント", q: "ルプルプ ヘアカラートリートメント", axisB: 0.24 },
  { key: "naiad", brand: "ナイアード", model: "ヘナ", q: "ナイアード ヘナ", axisB: 0.55 },
  { key: "salondepro", brand: "サロンドプロ", model: "カラーオンリタッチ", q: "サロンドプロ カラーオンリタッチ", axisB: 0.66 },
  { key: "bigen", brand: "ビゲン", model: "クリームトーン", q: "ビゲン クリームトーン", axisB: 0.84 },
  { key: "cielo", brand: "シエロ", model: "ムースカラー", q: "シエロ ムースカラー", axisB: 0.9 },
  { key: "blaune", brand: "ブローネ", model: "泡カラー", q: "ブローネ 泡カラー", axisB: 0.94 },
];

export const SHIRAGA_AXIS_B = {
  tab: "染め方×価格",
  left: "少しずつ",
  right: "1回でしっかり",
  note: "横＝染め方の目安（左：シャンプー・トリートメント／右：ヘアカラー）編集部による分類　縦＝最安値（実データ）",
};

export async function shiragaItems(): Promise<MapItem[]> {
  const rs = await Promise.all(SHIRAGA_MODELS.map((m) => compare(m.q, { minPrice: 300, ng: NG })));
  return SHIRAGA_MODELS.map((m, i) => {
    const offers = rs[i].offers;
    const rated = offers.filter((o) => o.reviewAverage != null && o.reviewCount > 0);
    const reviews = rated.reduce((s, o) => s + o.reviewCount, 0);
    const rating = reviews ? rated.reduce((s, o) => s + (o.reviewAverage as number) * o.reviewCount, 0) / reviews : null;
    return {
      key: m.key, brand: m.brand, model: m.model, axisB: m.axisB,
      price: offers[0]?.price ?? null, rating, reviews,
      image: offers.find((o) => o.image)?.image ?? null,
      url: offers[0]?.url ?? rs[i].links.rakuten,
    };
  })
    .filter((x) => x.price != null)
    .sort((a, b) => reviewScore(b.rating, b.reviews) - reviewScore(a.rating, a.reviews));
}

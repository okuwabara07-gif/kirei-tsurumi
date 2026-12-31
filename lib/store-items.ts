// 店頭受け取りの商品ページ /shop のデータ。中身はデータベース（掲載チェック画面で「載せる」にした商品）から読む。
import { createClient } from "@supabase/supabase-js";

export const DISCOUNT_PERCENT = 10;
export const DRYER_SECTION = "サロンで使っているドライヤー";

export const WORRIES = [
  { id: "color", label: "色・ツヤ" },
  { id: "wave", label: "うねり・広がり" },
  { id: "dry", label: "乾燥・パサつき" },
  { id: "bleach", label: "ハイトーン" },
  { id: "split", label: "枝毛・切れ毛" },
  { id: "firm", label: "ハリ・コシ" },
  { id: "scalp", label: "頭皮・抜け毛" },
  { id: "dryer", label: "ドライヤー前" },
  { id: "finish", label: "仕上げ" },
] as const;
export type WorryId = (typeof WORRIES)[number]["id"];

export const FINISHES = [
  { id: "airy", label: "ふんわり軽い" },
  { id: "sara", label: "さらさら" },
  { id: "moist", label: "しっとり" },
  { id: "soft", label: "やわらかい" },
  { id: "gloss", label: "ツヤ" },
  { id: "bundle", label: "束感・動き" },
] as const;
export type FinishId = (typeof FINISHES)[number]["id"];

export const PRICES = [
  { id: "p1", label: "3,000円未満", min: 0, max: 2999 },
  { id: "p2", label: "3,000円台", min: 3000, max: 3999 },
  { id: "p3", label: "4,000円台", min: 4000, max: 4999 },
  { id: "p4", label: "5,000円〜1万円台", min: 5000, max: 19999 },
  { id: "p5", label: "2万円以上", min: 20000, max: Infinity },
] as const;
export type PriceId = (typeof PRICES)[number]["id"];

export type Kind = "oil" | "milk" | "serum" | "shampoo" | "treatment" | "mask" | "spray" | "foam" | "tonic" | "dryer";

export type StoreItem = {
  id: string; section: string; maker: string; name: string; volume: string; price: number;
  priceKind: "shop" | "msrp" | "ref"; target: string; point: string; worries: string[];
  quasiDrug: boolean; inUse: boolean; stock: "store" | "order"; discount: boolean;
  kind: Kind; finish: string[]; weight: number | null; soft: number | null; image: number | null; photo: boolean;
};

export const PRICE_LABEL = { shop: "通常", msrp: "希望小売価格", ref: "参考価格" } as const;
export const sellPrice = (i: StoreItem) => (i.discount ? Math.floor((i.price * (100 - DISCOUNT_PERCENT)) / 100) : i.price);

export async function getStoreItems(): Promise<StoreItem[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  try {
    if (!url || !key) throw new Error("Supabase の設定がありません");
    const { data, error } = await createClient(url, key, { auth: { persistSession: false } }).rpc("kirei_shop_items");
    if (error) throw new Error(error.message);
    return (data ?? []) as StoreItem[];
  } catch (e) {
    // ビルド中だけは空で通す。公開後の更新で失敗したときは例外にして、直前のページを出し続ける。
    if (process.env.NEXT_PHASE === "phase-production-build") { console.error("shop:", e); return []; }
    throw e;
  }
}

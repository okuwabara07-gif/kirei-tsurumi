// 店頭受け取り専用の店販。price は店頭の通常価格（税込）。ここを直せばページ全体に反映される。
export const DISCOUNT_PERCENT = 10;
export const salePrice = (price: number) => Math.floor((price * (100 - DISCOUNT_PERCENT)) / 100);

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

export type StoreItem = {
  id: string; name: string; volume: string; price: number; target: string; point: string; worries: WorryId[]; quasiDrug?: true;
};
export type StoreBrand = { brand: string; maker: string; items: StoreItem[] };

export const STORE_BRANDS: StoreBrand[] = [
  { brand: "サブリミック", maker: "資生堂プロフェッショナル", items: [
    { id: "sub-brilliance", name: "ルミノフォース ブリリアンスオイル", volume: "100mL", price: 3900, target: "カラーをした髪", point: "髪につやを与え、なめらかな手ざわりに。洗い流さないオイル。", worries: ["color"] },
    { id: "sub-sheer", name: "エアリーフロー シアーオイル", volume: "100mL", price: 3900, target: "くせ・広がりが気になる髪", point: "髪をしなやかにし、まとまりやすく。洗い流さないオイル。", worries: ["wave"] },
    { id: "sub-velvet", name: "アクアインテンシブ ベルベットオイル", volume: "100mL", price: 3900, target: "乾燥した髪", point: "髪の水分・油分を補い、しっとりやわらかな手ざわりに。", worries: ["dry"] },
    { id: "sub-fluid", name: "エアリーフロー リファイニングフルイド", volume: "125mL", price: 3400, target: "うねり・広がりでまとまらない髪", point: "髪をしなやかに、扱いやすく。洗い流さないミルク。", worries: ["wave"] },
    { id: "sub-wonder", name: "ワンダーシールド", volume: "125mL", price: 4500, target: "パサつき・まとまりにくさが気になる髪", point: "ドライヤーの前になじませて、くしどおりのよい髪に。", worries: ["dryer"] },
  ] },
  { brand: "N.（エヌドット）", maker: "ナプラ", items: [
    { id: "n-polish", name: "ポリッシュオイル", volume: "150mL", price: 3700, target: "乾燥・パサつきが気になる髪", point: "髪につやを与え、自然な束感に。スタイリングオイル。", worries: ["dry", "finish"] },
  ] },
  { brand: "エルジューダ", maker: "ミルボン", items: [
    { id: "elj-serum", name: "エクストラリペア セラム", volume: "120mL", price: 4000, target: "絡まり・毛先の広がりが気になる髪", point: "なめらかな指どおりに。洗い流さないトリートメント。", worries: ["color"] },
    { id: "elj-milky", name: "エクストラリペア ミルキーセラム", volume: "120mL", price: 4000, target: "パサつき・ゴワつきが気になる髪", point: "ゴワつく毛先を、しっとりまとまりやすく。洗い流さないトリートメント。", worries: ["dry"] },
  ] },
  { brand: "ファイバークリニクス", maker: "シュワルツコフ プロフェッショナル", items: [
    { id: "fc-tribond", name: "トライボンド シャンプー", volume: "250mL", price: 2200, target: "枝毛・切れ毛が気になる髪", point: "枝毛・切れ毛を防ぐシャンプー。", worries: ["split"] },
    { id: "fc-tame", name: "ティム トリートメント", volume: "250mL", price: 1800, target: "くせ・広がりでまとまらない髪", point: "髪をしなやかにし、まとまりやすく。", worries: ["wave"] },
    { id: "fc-hydrate", name: "ハイドレート トリートメント", volume: "250mL", price: 1800, target: "乾燥・パサつきが気になる髪", point: "髪にうるおいを与え、保つ。", worries: ["dry"] },
    { id: "fc-fortify", name: "フォーティファイ ブースター", volume: "45g", price: 2200, target: "ハリ・コシがほしい髪", point: "トリートメントに混ぜて、髪にハリ・コシを与える。", worries: ["firm"] },
    { id: "fc-vibrancy", name: "バイブランシー ヘアマスク", volume: "250mL", price: 2700, target: "カラーをした髪", point: "髪につやを与え、なめらかに。集中ケアのヘアマスク。", worries: ["color"] },
  ] },
  { brand: "ファイバープレックス", maker: "シュワルツコフ プロフェッショナル", items: [
    { id: "fp-shampoo", name: "ボンドシャンプー", volume: "250mL", price: 3600, target: "ブリーチ・ハイトーンの髪", point: "きしみにくい洗い上がり。", worries: ["bleach"] },
    { id: "fp-treatment", name: "ボンドトリートメント", volume: "250g", price: 4400, target: "ブリーチ・ハイトーンの髪", point: "髪の水分・油分を補い、くしどおりをよくする。", worries: ["bleach"] },
    { id: "fp-milk", name: "ボンドミルク", volume: "100g", price: 3600, target: "ブリーチ・カラー後のパサつき", point: "髪にうるおいを与え、しっとり。洗い流さないミルク。", worries: ["bleach"] },
    { id: "fp-oil", name: "ボンドオイル", volume: "150mL", price: 4300, target: "ブリーチ・ハイトーンの髪", point: "髪につやを与え、まとまる髪に。洗い流さないオイル。", worries: ["bleach"] },
  ] },
  { brand: "頭皮ケア・スタイリング", maker: "資生堂プロフェッショナル", items: [
    { id: "adeno", name: "アデノバイタル アドバンスト スカルプエッセンス", volume: "180mL", price: 7700, target: "抜け毛・薄毛が気になる方", point: "薬用育毛エッセンス。育毛・発毛促進・脱毛の予防に。", worries: ["scalp"], quasiDrug: true },
    { id: "sw-primer", name: "ステージワークス モイスチャーライジングプライマー", volume: "150mL", price: 2600, target: "乾燥・パサつきが気になる髪", point: "スタイリングの前になじませる下地ミルク。", worries: ["dry", "dryer"] },
    { id: "sw-luster", name: "ステージワークス ラスタースプレー", volume: "165g", price: 2000, target: "ツヤがほしい髪", point: "仕上げのひと吹きでツヤを。セット力のないスプレー。", worries: ["color", "finish"] },
  ] },
];

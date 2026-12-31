// 髪の状態 → マップ上の位置 → おすすめ商品。縦 weight（0=軽い〜100=しっとり重め）、横 soft（0=ハリ・コシ〜100=やわらかい）。
// 位置と点数は当店の目安。診断（医療・効能の判定）ではない。
import { FINISHES, WORRIES, type FinishId, type StoreItem, type WorryId } from "./store-items";

export const HAIR_QUESTIONS = [
  { id: "thick", text: "髪の太さは？", choices: [["thin", "細い"], ["mid", "普通"], ["thick", "太い"]] },
  { id: "touch", text: "乾かしたあとの手触りは？", choices: [["moist", "しっとりまとまる"], ["mid", "普通"], ["dry", "パサつく"], ["rough", "きしむ・からまる"]] },
  { id: "morning", text: "朝のまとまりは？", choices: [["ok", "まとまる"], ["flat", "ぺたんとなる"], ["spread", "広がる"], ["wave", "うねる"]] },
  { id: "worry", text: "いちばん気になることは？", choices: WORRIES.filter((w) => w.id !== "dryer" && w.id !== "finish").map((w) => [w.id, w.label]) },
  { id: "finish", text: "どんな仕上がりにしたい？", choices: FINISHES.map((f) => [f.id, f.label]) },
] as const;
export type Answers = Record<string, string>;
export type Point = { weight: number; soft: number };

const clamp = (n: number) => Math.min(92, Math.max(8, n));
const GOAL: Record<FinishId, [number, number]> = { airy: [20, 25], sara: [32, 50], moist: [66, 70], soft: [48, 82], gloss: [56, 56], bundle: [72, 42] };

export function hairPoints(a: Answers): { now: Point; goal: Point } {
  const soft = { thin: 78, mid: 50, thick: 22 }[a.thick] ?? 50;
  const w = 50 + ({ moist: 22, mid: 0, dry: -16, rough: -24 }[a.touch] ?? 0) + ({ ok: 6, flat: 18, spread: -16, wave: -8 }[a.morning] ?? 0);
  const [gw, gs] = GOAL[a.finish as FinishId] ?? [50, 50];
  // 細い髪・ぺたんとなる髪は軽め、太い髪・広がる髪は重めの商品へ寄せる
  const shift = (a.thick === "thin" ? -8 : a.thick === "thick" ? 8 : 0) + (a.morning === "flat" ? -8 : a.morning === "spread" ? 8 : 0);
  return { now: { weight: clamp(w), soft: clamp(soft) }, goal: { weight: clamp(gw + shift), soft: clamp(gs) } };
}

const group = (i: StoreItem) => (["shampoo", "treatment", "mask"].includes(i.kind) ? "wash" : i.kind === "tonic" ? "scalp" : ["spray", "foam"].includes(i.kind) ? "style" : "leave");

export function recommend(items: StoreItem[], a: Answers, n = 3): { item: StoreItem; why: string }[] {
  const { goal } = hairPoints(a);
  const worry = a.worry as WorryId, finish = a.finish as FinishId;
  const scored = items.filter((i) => i.kind !== "dryer").map((item) => {
    const hitW = item.worries.includes(worry), hitF = item.finish.includes(finish);
    const near = item.weight == null || item.soft == null ? 0 : 2 * Math.max(0, 1 - Math.hypot(item.weight - goal.weight, item.soft - goal.soft) / 70);
    const why = [hitW && `「${WORRIES.find((w) => w.id === worry)?.label}」が気になる方に`, hitF && `「${FINISHES.find((f) => f.id === finish)?.label}」の仕上がり`, !hitW && !hitF && "なりたい質感に近い商品"].filter(Boolean).join("・");
    return { item, why, hitW, score: (hitW ? 5 : 0) + (hitF ? 2 : 0) + near };
  }).filter((x) => x.item.kind !== "tonic" || x.hitW).sort((x, y) => y.score - x.score);
  // 同じ種類ばかりにならないよう、まず種類ごとに1つ、足りなければ点数順で補う
  const out: typeof scored = [];
  for (const x of scored) if (out.length < n && x.score >= 3 && !out.some((o) => group(o.item) === group(x.item))) out.push(x);
  for (const x of scored) if (out.length < n && !out.includes(x)) out.push(x);
  return out.sort((x, y) => y.score - x.score).map(({ item, why }) => ({ item, why }));
}

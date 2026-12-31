import type { Kind, StoreItem } from "@/lib/store-items";

// 写真がまだない商品は、種類がわかる線画と「写真準備中」を出す（特定の製品の形は描かない）
const SHAPE: Record<Kind, string> = {
  oil: "M24 26h16v34a4 4 0 0 1-4 4h-8a4 4 0 0 1-4-4zM28 26v-8h8v8M30 18v-6h4v6M24 40h16",
  serum: "M22 30h20v30a4 4 0 0 1-4 4H26a4 4 0 0 1-4-4zM27 30v-7h10v7M32 23v-7M32 16h-9v4M22 42h20",
  milk: "M22 30h20v30a4 4 0 0 1-4 4H26a4 4 0 0 1-4-4zM27 30v-7h10v7M32 23v-7M32 16h-9v4M22 42h20",
  shampoo: "M18 30h28v30a4 4 0 0 1-4 4H22a4 4 0 0 1-4-4zM27 30v-7h10v7M32 23v-9M32 14H19v5M18 42h28",
  treatment: "M20 14h24l-3 40H23zM24 54h16v9H24zM22 26h20",
  mask: "M14 34h36v24a5 5 0 0 1-5 5H19a5 5 0 0 1-5-5zM12 24h40v10H12z",
  spray: "M23 28h18v36H23zM23 28c0-6 4-8 9-8s9 2 9 8M29 20v-8h6v8M23 42h18",
  foam: "M23 28h18v36H23zM23 28c0-6 4-8 9-8s9 2 9 8M29 20v-6h9v-3M23 42h18",
  tonic: "M24 32h16v32H24zM24 32l6-10h4l6 10M30 22l2-12 2 12M24 44h16",
  dryer: "M12 18h26a12 12 0 0 1 0 24H12zM12 22H7v16h5M30 42l4 22h9l-5-23M38 24a6 6 0 0 1 0 12",
};

export default function ItemPhoto({ item, size = 92 }: { item: StoreItem; size?: number }) {
  const box = { flex: "none", width: size, height: size, borderRadius: 10, border: "1px solid #e6e1d6", overflow: "hidden", background: "#fff" } as const;
  const src = item.image ? `/shop/img/${item.id}?v=${item.image}` : item.photo ? `/shop-photos/${item.id}.jpg` : null;
  if (src)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={`${item.name}の写真`} width={size} height={size} loading="lazy" style={{ ...box, objectFit: "cover", display: "block" }} />;
  return (
    <span role="img" aria-label="写真準備中" style={{ ...box, background: "#FBF8F1", display: "grid", placeItems: "center", alignContent: "center" }}>
      <svg viewBox="0 0 64 72" width={size * 0.56} height={size * 0.62} fill="none" stroke="#9C7E5C" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" aria-hidden><path d={SHAPE[item.kind]} /></svg>
      {size >= 80 && <span aria-hidden style={{ fontSize: 14, lineHeight: 1.3, color: "#6F655D" }}>写真準備中</span>}
    </span>
  );
}

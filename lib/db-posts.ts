import type { Post } from "./blog";

// 運営画面で承認された記事だけを出す。
// kirei_articles には 2026年の自動作成分（重複のため非公開）が残っているので、この日より前は読まない。
const SINCE = "2027-01-01T00:00:00+09:00";
const URL_ = "https://fmpmgilgvvfezursmyic.supabase.co/rest/v1/kirei_articles";
// 公開用の鍵（一般公開の行を読むだけ）
const KEY = "sb_publishable_Diqw0SqHiT3SRVhxuNjGvA_bKmk_HYn";

export async function getDbPosts(): Promise<Post[]> {
  try {
    const q = new URLSearchParams({ select: "slug,title,cluster,excerpt,content,published_at", published_at: `gte.${SINCE}`, order: "published_at.desc", limit: "200" });
    const res = await fetch(`${URL_}?${q}`, { headers: { apikey: KEY }, next: { revalidate: 600 }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`kirei_articles ${res.status}`);
    const rows = (await res.json()) as { slug: string; title: string; cluster: string | null; excerpt: string | null; content: string; published_at: string }[];
    return rows.map(r => ({
      slug: r.slug,
      title: r.title,
      date: new Date(r.published_at).toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" }),
      description: r.excerpt ?? "",
      category: r.cluster ?? "ヘアケア",
      content: r.content,
      source: "db" as const,
    }));
  } catch (e) {
    // 取得できなくても、既存の記事は表示する
    console.error("getDbPosts", e);
    return [];
  }
}

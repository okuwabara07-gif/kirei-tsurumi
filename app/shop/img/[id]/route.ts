import { createClient } from "@supabase/supabase-js";

// 掲載中の商品の写真（掲載チェック画面で登録したJPEG）。URLに更新時刻 v が付くので長くキャッシュできる
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-z0-9-]{2,40}$/.test(id)) return new Response(null, { status: 404 });
  const { data, error } = await createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } }).rpc("kirei_shop_image", { p_id: id });
  if (error) return new Response(null, { status: 503 });
  if (!data) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(Buffer.from(data as string, "base64")), {
    headers: { "Content-Type": "image/jpeg", "X-Content-Type-Options": "nosniff", "Cache-Control": "public, max-age=86400, s-maxage=31536000" },
  });
}

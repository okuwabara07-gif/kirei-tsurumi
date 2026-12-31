import { makeRouteHandler } from '@keystatic/next/route-handler';
import config from '../../../../keystatic.config';

export const dynamic = 'force-dynamic';

const handler = makeRouteHandler({ config });

// 記事の編集は手元のパソコンだけで使う。本番で開いているとサーバー内のファイルが誰でも見えてしまう
const localOnly = (fn: typeof handler.GET): typeof handler.GET =>
  process.env.NODE_ENV === 'development' ? fn : async () => new Response('Not Found', { status: 404 });

export const GET = localOnly(handler.GET);
export const POST = localOnly(handler.POST);

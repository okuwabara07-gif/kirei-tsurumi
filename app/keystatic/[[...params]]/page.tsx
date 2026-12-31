import { notFound } from 'next/navigation';
import { makePage } from '@keystatic/next/ui/app';
import config from '../../../keystatic.config';

const Editor = makePage(config);

// 編集画面は手元のパソコンだけで開く
export default function Page() {
  if (process.env.NODE_ENV !== 'development') notFound();
  return <Editor />;
}

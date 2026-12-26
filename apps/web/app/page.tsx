import type { Metadata } from 'next';
import { copy } from '@/lib/copy';
import { Top } from './Top';

/** 検索結果では、サービス名を知らない人にも内容が伝わるようにする */
export const metadata: Metadata = { title: { absolute: copy.titles.top } };

export default function TopPage() {
  return <Top />;
}

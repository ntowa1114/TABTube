import type { Metadata } from 'next';
import { Suspense } from 'react';
import { copy } from '@/lib/copy';
import { PlaylistPage } from './PlaylistPage';

/** 共有リンクは「知っている人だけ」が見るものなので、検索結果には出さない */
export const metadata: Metadata = { title: copy.titles.playlist, robots: { index: false } };

export default function Page() {
  return (
    <Suspense>
      <PlaylistPage />
    </Suspense>
  );
}

import type { Metadata } from 'next';
import { Suspense } from 'react';
import { copy } from '@/lib/copy';
import { PlaylistPage } from './PlaylistPage';

export const metadata: Metadata = { title: copy.titles.playlist };

export default function Page() {
  return (
    <Suspense>
      <PlaylistPage />
    </Suspense>
  );
}

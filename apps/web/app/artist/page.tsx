import type { Metadata } from 'next';
import { Suspense } from 'react';
import { copy } from '@/lib/copy';
import { Artist } from './Artist';

export const metadata: Metadata = { title: copy.titles.artist };

export default function ArtistPage() {
  return (
    <Suspense>
      <Artist />
    </Suspense>
  );
}

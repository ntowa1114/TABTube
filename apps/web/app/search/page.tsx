import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PageHeading } from '@/components/PageHeading';
import { copy } from '@/lib/copy';
import { Search } from './Search';

export const metadata: Metadata = { title: copy.nav.search };

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <PageHeading title={copy.nav.search} description={copy.library.searchDescription} />
      }
    >
      <Search />
    </Suspense>
  );
}

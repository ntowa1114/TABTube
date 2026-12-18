import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PageHeading } from '@/components/PageHeading';
import { copy } from '@/lib/copy';
import { Home } from './Home';

export const metadata: Metadata = { title: copy.nav.home };

export default function HomePage() {
  return (
    <Suspense
      fallback={<PageHeading title={copy.nav.home} description={copy.library.homeDescription} />}
    >
      <Home />
    </Suspense>
  );
}

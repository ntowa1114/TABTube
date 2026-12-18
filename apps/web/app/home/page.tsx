import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/PagePlaceholder';
import { copy } from '@/lib/copy';

export const metadata: Metadata = { title: copy.nav.home };

export default function HomePage() {
  return <PagePlaceholder title={copy.nav.home} />;
}

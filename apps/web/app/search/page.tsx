import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/PagePlaceholder';
import { copy } from '@/lib/copy';

export const metadata: Metadata = { title: copy.nav.search };

export default function SearchPage() {
  return <PagePlaceholder title={copy.nav.search} />;
}

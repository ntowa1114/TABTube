import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/PagePlaceholder';
import { copy } from '@/lib/copy';

export const metadata: Metadata = { title: copy.titles.artist };

export default function ArtistPage() {
  return <PagePlaceholder title={copy.titles.artist} />;
}

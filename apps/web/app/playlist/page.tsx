import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/PagePlaceholder';
import { copy } from '@/lib/copy';

export const metadata: Metadata = { title: copy.titles.playlist };

export default function PlaylistPage() {
  return <PagePlaceholder title={copy.titles.playlist} />;
}

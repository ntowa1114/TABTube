import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/PagePlaceholder';
import { copy } from '@/lib/copy';

export const metadata: Metadata = { title: copy.nav.player };

export default function WatchPage() {
  return <PagePlaceholder title={copy.nav.player} />;
}

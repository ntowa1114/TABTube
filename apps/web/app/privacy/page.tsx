import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/PagePlaceholder';
import { copy } from '@/lib/copy';

export const metadata: Metadata = { title: copy.titles.privacy };

export default function PrivacyPage() {
  return <PagePlaceholder title={copy.titles.privacy} />;
}

import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/PagePlaceholder';
import { copy } from '@/lib/copy';

export const metadata: Metadata = { title: copy.titles.terms };

export default function TermsPage() {
  return <PagePlaceholder title={copy.titles.terms} />;
}

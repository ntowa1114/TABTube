import Link from 'next/link';
import { copy } from '@/lib/copy';
import { cx } from '@/lib/cx';

/** 規約類の4つのリンク。YouTube の規約上、全画面から辿れるようにする */
export function LegalLinks({ className }: { className?: string }) {
  const link = 'py-1 hover:underline pointer-coarse:py-2.5';
  return (
    <nav aria-label={copy.legal.label} className={cx('flex text-meta text-muted', className)}>
      <Link href="/terms/" className={link}>
        {copy.legal.terms}
      </Link>
      <Link href="/privacy/" className={link}>
        {copy.legal.privacy}
      </Link>
      <a href="https://www.youtube.com/t/terms" target="_blank" rel="noreferrer" className={link}>
        {copy.legal.youtubeTerms}
      </a>
      <a
        href="https://policies.google.com/privacy"
        target="_blank"
        rel="noreferrer"
        className={link}
      >
        {copy.legal.googlePrivacy}
      </a>
    </nav>
  );
}

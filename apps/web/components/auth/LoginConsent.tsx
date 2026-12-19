import Link from 'next/link';
import { copy } from '@/lib/copy';
import { cx } from '@/lib/cx';

/** ログインボタンの近くに置く同意の一文。入力中の内容を失わないよう、別のタブで開く */
export function LoginConsent({ className }: { className?: string }) {
  const link = (href: string, label: string) => (
    <Link href={href} target="_blank" className="text-accent underline">
      {label}
    </Link>
  );
  return (
    <p className={cx('text-meta text-muted', className)}>
      ログインすると、{link('/terms/', copy.legal.terms)}と{link('/privacy/', copy.legal.privacy)}
      に同意したものとみなします。
    </p>
  );
}

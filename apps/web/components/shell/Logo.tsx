import Link from 'next/link';
import { copy } from '@/lib/copy';

export function Logo() {
  return (
    <Link href="/" className="inline-flex min-h-11 items-center gap-2 text-item font-bold">
      <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden>
        <rect width="26" height="26" rx="6" className="fill-action" />
        <path d="M10 7.5v11l8.5-5.5z" className="fill-on-action" />
      </svg>
      {copy.appName}
    </Link>
  );
}

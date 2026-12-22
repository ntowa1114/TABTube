import Image from 'next/image';
import Link from 'next/link';
import logoDark from '@/assets/brand/logo-dark.png';
import logoLight from '@/assets/brand/logo-light.png';
import { copy } from '@/lib/copy';

/** ヘッダーのロゴ。テーマに合わせて画像を切り替える（画像は assets/brand） */
export function Logo() {
  return (
    <Link href="/" className="inline-flex min-h-11 items-center">
      <Image src={logoLight} alt={copy.appName} priority className="h-7 w-auto dark:hidden" />
      <Image src={logoDark} alt={copy.appName} priority className="hidden h-7 w-auto dark:block" />
    </Link>
  );
}

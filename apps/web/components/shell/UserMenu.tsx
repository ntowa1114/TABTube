'use client';

import { User } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/components/auth/AuthProvider';
import { Button } from '@/components/ui/Button';
import { copy } from '@/lib/copy';

/** ヘッダーの右端。ログイン中は利用者のアイコン、未ログインなら「ログイン」 */
export function UserMenu() {
  const { status, user, signIn } = useAuth();
  if (status === 'loading') return <div aria-hidden className="size-7 rounded-pill bg-border" />;
  if (status === 'guest') {
    return (
      <Button variant="secondary" size="sm" onClick={() => void signIn().catch(() => undefined)}>
        {copy.nav.login}
      </Button>
    );
  }
  return (
    <Link
      href="/me/"
      aria-label={copy.nav.me}
      className="inline-flex items-center justify-center rounded-pill pointer-coarse:size-11"
    >
      {user.picture ? (
        // 静的書き出しでは next/image の最適化が使えない
        <img
          src={user.picture}
          alt=""
          width={28}
          height={28}
          referrerPolicy="no-referrer"
          className="size-7 rounded-pill bg-surface"
        />
      ) : (
        <span className="inline-flex size-7 items-center justify-center rounded-pill border border-border bg-surface text-muted">
          <User size={16} aria-hidden />
        </span>
      )}
    </Link>
  );
}

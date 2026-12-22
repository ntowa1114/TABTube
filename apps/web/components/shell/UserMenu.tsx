'use client';

import { ListMusic, LogOut, Settings, User } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { Button } from '@/components/ui/Button';
import { Menu } from '@/components/ui/Menu';
import { copy } from '@/lib/copy';

const shape =
  'inline-flex shrink-0 items-center justify-center rounded-pill pointer-coarse:size-11';

/**
 * ヘッダーの右端。ログイン中は利用者のアイコン、未ログインなら「ログイン」。
 * プレイヤーでは、開いたメニューが動画に重なるので、マイページへのリンクだけにする。
 */
export function UserMenu({ menu = false }: { menu?: boolean }) {
  const { status, user, signIn, signOut } = useAuth();
  const router = useRouter();
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  if (status === 'loading') return <div aria-hidden className="size-7 rounded-pill bg-border" />;
  if (status === 'guest') {
    // 表示と再生の設定はゲストでも変えられる（#72）
    return (
      <>
        <Link
          href="/me/settings/"
          aria-label={copy.titles.settings}
          title={copy.titles.settings}
          className={`${shape} size-8 text-muted hover:bg-surface hover:text-fg`}
        >
          <Settings size={18} aria-hidden />
        </Link>
        <Button variant="secondary" size="sm" onClick={() => void signIn().catch(() => undefined)}>
          {copy.nav.login}
        </Button>
      </>
    );
  }
  const icon = user.picture ? (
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
  );
  if (!menu) {
    return (
      <Link href="/me/" aria-label={copy.nav.me} className={shape}>
        {icon}
      </Link>
    );
  }
  const go = (href: string) => () => router.push(href);
  return (
    <>
      <button
        ref={ref}
        type="button"
        aria-label={copy.header.account}
        title={copy.header.account}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={shape}
      >
        {icon}
      </button>
      {open && (
        <Menu
          label={copy.header.account}
          anchorRef={ref}
          onClose={() => setOpen(false)}
          items={[
            { id: 'me', label: copy.nav.me, icon: User, onSelect: go('/me/') },
            {
              id: 'playlists',
              label: copy.titles.playlist,
              icon: ListMusic,
              onSelect: go('/me/?tab=playlists'),
            },
            {
              id: 'settings',
              label: copy.titles.settings,
              icon: Settings,
              onSelect: go('/me/settings/'),
            },
            {
              id: 'logout',
              label: copy.settings.logout,
              icon: LogOut,
              onSelect: () => void signOut().catch(() => undefined),
            },
          ]}
        />
      )}
    </>
  );
}

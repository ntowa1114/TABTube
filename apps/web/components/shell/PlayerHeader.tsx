'use client';

import { Keyboard, Search } from 'lucide-react';
import Link from 'next/link';
import { buttonClass } from '@/components/ui/Button';
import { copy } from '@/lib/copy';
import { cx } from '@/lib/cx';
import { player } from '@/lib/player/controller';
import { playerUi, usePlayerUi } from '@/lib/player/ui';
import { headerIcon } from './header-icon';
import { Logo } from './Logo';
import { ThemeToggle } from './ThemeToggle';
import { UserMenu } from './UserMenu';

/** プレイヤーの簡易ヘッダー（48px）。スマホでは動画を上端に固定するので、一緒に流れる */
export function PlayerHeader() {
  const blocked = usePlayerUi((s) => s.keysBlocked);
  return (
    <header className="flex h-12 items-center justify-between gap-4 border-b border-border bg-bg px-4 lg:sticky lg:top-0 lg:z-20 lg:px-5">
      <div className="flex items-center gap-2">
        <Logo />
        <span className="flex items-center gap-2 text-body max-sm:hidden">
          <span aria-hidden className="text-muted">
            /
          </span>
          {copy.nav.player}
        </span>
      </div>
      <div className="flex items-center gap-1 lg:gap-2">
        <p
          className={cx(
            'mr-2 hidden items-center gap-1.5 text-meta lg:flex',
            blocked ? 'font-bold text-danger' : 'text-muted',
          )}
        >
          <Keyboard size={16} aria-hidden />
          {blocked ? copy.player.keysOff : copy.player.keysOn}
        </p>
        <button
          type="button"
          aria-label={copy.player.help}
          title={`${copy.player.help}（?）`}
          onClick={() => {
            player.pause();
            playerUi.set({ help: true });
          }}
          className={buttonClass('secondary', 'sm', 'w-8 px-0! max-lg:hidden pointer-coarse:w-11')}
        >
          ?
        </button>
        <Link
          href="/search/"
          aria-label={copy.header.search}
          title={copy.header.search}
          className={headerIcon}
        >
          <Search size={18} aria-hidden />
        </Link>
        <ThemeToggle />
        <UserMenu />
      </div>
    </header>
  );
}

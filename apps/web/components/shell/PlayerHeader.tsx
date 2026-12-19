'use client';

import { Keyboard } from 'lucide-react';
import { buttonClass } from '@/components/ui/Button';
import { copy } from '@/lib/copy';
import { cx } from '@/lib/cx';
import { player } from '@/lib/player/controller';
import { playerUi, usePlayerUi } from '@/lib/player/ui';
import { Logo } from './Logo';

/** プレイヤーの簡易ヘッダー（48px）。スマホでは動画を上端に固定するので、一緒に流れる */
export function PlayerHeader() {
  const blocked = usePlayerUi((s) => s.keysBlocked);
  return (
    <header className="flex h-12 items-center justify-between gap-4 border-b border-border bg-bg px-4 lg:sticky lg:top-0 lg:z-20 lg:px-5">
      <div className="flex items-center gap-2">
        <Logo />
        <span className="flex items-center gap-2 text-body">
          <span aria-hidden className="text-muted">
            /
          </span>
          {copy.nav.player}
        </span>
      </div>
      <div className="hidden items-center gap-4 lg:flex">
        <p
          className={cx(
            'flex items-center gap-1.5 text-meta',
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
          className={buttonClass('secondary', 'sm', 'w-8 px-0! pointer-coarse:w-11')}
        >
          ?
        </button>
      </div>
    </header>
  );
}

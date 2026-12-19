'use client';

import { Clock, X } from 'lucide-react';
import Link from 'next/link';
import { Thumbnail } from '@/components/Thumbnail';
import { IconButton } from '@/components/ui/IconButton';
import { copy } from '@/lib/copy';
import { cx } from '@/lib/cx';
import { INSTRUMENT_VIEW } from '@/lib/instruments';
import { playerUi, usePlayerUi } from '@/lib/player/ui';
import { forgetPlace } from '@/lib/tab-memory';

/** 動画を開いたまま別の画面へ移ったときの、戻り口。見えないプレイヤーは操作できないので、再生ボタンは付けない */
export function PracticingBar({ className }: { className?: string }) {
  const practicing = usePlayerUi((s) => s.practicing);
  if (!practicing) return null;
  const { youtubeId, songTitle, artistName, instrument, href } = practicing;
  return (
    <section
      aria-label={copy.player.practicing}
      className={cx('relative border-border bg-bg p-2 hover:bg-surface', className)}
    >
      <p className="flex h-5 items-center gap-1.5 text-meta font-bold text-accent">
        <Clock size={14} aria-hidden />
        {copy.player.practicing}
      </p>
      <Link
        href={href}
        className="mt-1 flex items-center gap-2 after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-accent"
      >
        <Thumbnail youtubeId={youtubeId} className="h-[25px] w-11 shrink-0 rounded-[2px]" />
        <span className="min-w-0">
          <span className="block truncate text-body leading-5 font-bold">{songTitle}</span>
          <span className="block truncate text-meta leading-4 text-muted">
            {artistName} · {INSTRUMENT_VIEW[instrument].label}
          </span>
        </span>
      </Link>
      <IconButton
        plain
        size={32}
        icon={X}
        label={copy.player.closePracticing}
        className="absolute top-0 right-0 z-10"
        onClick={() => {
          forgetPlace('player');
          playerUi.set({ target: null, practicing: null });
        }}
      />
    </section>
  );
}

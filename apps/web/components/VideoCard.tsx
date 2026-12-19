'use client';

import { formatTime, type Instrument, type VideoSummary } from '@tabtube/shared';
import { Ellipsis, Flag, Heart, HeartOff, ListPlus } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState, type ReactNode } from 'react';
import { copy } from '@/lib/copy';
import { cx } from '@/lib/cx';
import { artistHref, watchHref } from '@/lib/links';
import { rememberLaunch } from '@/lib/player/launch';
import { InstrumentBadge } from './InstrumentBadge';
import { Thumbnail } from './Thumbnail';
import { IconButton } from './ui/IconButton';
import { Menu } from './ui/Menu';
import { Skeleton } from './ui/States';

/** ログインが必要な操作。未ログインのときに M-10 を出すのは、渡す側の仕事（useRequireAuth） */
export interface VideoCardActions {
  onToggleFavorite: (video: VideoSummary) => void;
  onAddToPlaylist: (video: VideoSummary, instrument: Instrument) => void;
  onReport: (video: VideoSummary) => void;
}

interface VideoCardProps {
  video: VideoSummary;
  layout: 'grid' | 'list';
  /** 絞り込み中の楽器。なければ先頭の楽器で開く */
  preferredInstrument?: Instrument;
  isFavorite: boolean;
  actions: VideoCardActions;
  /** 続きから開くときの秒 */
  start?: number;
  /** 「2時間前」など、アーティスト名の下に添える文字 */
  note?: string;
  /** 右のボタンの前に足すもの（マイページの「編集」など） */
  extra?: ReactNode;
}

export function VideoCard({
  video,
  layout,
  preferredInstrument,
  isFavorite,
  actions,
  start,
  note,
  extra,
}: VideoCardProps) {
  const { youtubeId, songTitle, artist, instruments, favoriteCount, durationSec } = video;
  const cardRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const instrument =
    preferredInstrument && instruments.includes(preferredInstrument)
      ? preferredInstrument
      : (instruments[0] ?? 'other');
  const unavailable = video.status === 'unavailable';
  const grid = layout === 'grid';
  const time = durationSec === undefined ? null : formatTime(durationSec, false);

  return (
    <article
      ref={cardRef}
      className={cx(
        'relative min-w-0 rounded-control border border-border bg-bg hover:bg-surface',
        grid ? 'flex flex-col' : 'flex items-center gap-3 p-3',
        unavailable && 'opacity-50',
      )}
    >
      <div
        data-thumb
        className={cx(
          'relative shrink-0 overflow-hidden',
          grid
            ? 'aspect-[316/136] rounded-t-[5px]'
            : 'h-[50px] w-[88px] rounded-[4px] lg:h-[63px] lg:w-28',
        )}
      >
        <Thumbnail youtubeId={youtubeId} className="size-full" />
        {unavailable ? (
          <span className="absolute inset-0 flex items-center justify-center bg-black/60 text-meta font-bold text-white">
            {copy.video.unavailable}
          </span>
        ) : (
          time && (
            <span className="tabular absolute right-1 bottom-1 rounded-[4px] bg-black/60 px-1 text-meta text-white">
              <span className="sr-only">{copy.video.duration(time)}</span>
              <span aria-hidden>{time}</span>
            </span>
          )
        )}
      </div>

      <div className={cx('flex min-w-0 flex-1 items-start gap-1', grid && 'p-3')}>
        <div className="min-w-0 flex-1">
          <h3 title={songTitle} className="truncate text-item font-bold">
            {/* after でカード全体を押せるようにする。ほかのリンクやボタンは z-10 で上に出す */}
            <Link
              href={watchHref(youtubeId, instrument, undefined, start)}
              onClick={() =>
                rememberLaunch(youtubeId, cardRef.current?.querySelector('[data-thumb]') ?? null)
              }
              className="after:absolute after:inset-0 after:rounded-control focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-accent"
            >
              {songTitle}
            </Link>
          </h3>
          <p className="flex text-meta text-muted">
            <Link
              href={artistHref(artist.id)}
              title={artist.name}
              className="relative z-10 truncate hover:text-accent hover:underline"
            >
              {artist.name}
            </Link>
          </p>
          {note && <p className="text-meta text-muted">{note}</p>}
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {instruments.map((i) => (
              <InstrumentBadge
                key={i}
                instrument={i}
                href={watchHref(youtubeId, i)}
                className="relative z-10"
              />
            ))}
            <span className="inline-flex items-center gap-1 text-meta text-muted">
              <Heart
                size={13}
                aria-hidden
                className={isFavorite ? 'fill-danger text-danger' : ''}
              />
              {isFavorite && <span className="sr-only">{copy.video.favorited}</span>}
              {favoriteCount > 0 && (
                <>
                  <span className="sr-only">{copy.video.favorites(favoriteCount)}</span>
                  <span aria-hidden>{favoriteCount}</span>
                </>
              )}
            </span>
          </div>
        </div>
        <div className="relative z-10 -mr-1.5 flex shrink-0 items-center">
          {extra}
          <IconButton
            plain
            size={32}
            icon={ListPlus}
            label={copy.video.addToPlaylist}
            // ボタンが増える一覧では、スマホで曲名が読めるようにメニューへ移す
            className={extra ? 'max-sm:hidden' : undefined}
            onClick={() => actions.onAddToPlaylist(video, instrument)}
          />
          <IconButton
            ref={menuRef}
            plain
            size={32}
            icon={Ellipsis}
            label={copy.video.menu(songTitle)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          />
        </div>
      </div>

      {menuOpen && (
        <Menu
          label={copy.video.menu(songTitle)}
          anchorRef={menuRef}
          onClose={() => setMenuOpen(false)}
          items={[
            ...(extra
              ? [
                  {
                    id: 'playlist',
                    label: copy.video.addToPlaylist,
                    icon: ListPlus,
                    onSelect: () => actions.onAddToPlaylist(video, instrument),
                  },
                ]
              : []),
            {
              id: 'favorite',
              label: isFavorite ? copy.video.unfavorite : copy.video.favorite,
              icon: isFavorite ? HeartOff : Heart,
              onSelect: () => actions.onToggleFavorite(video),
            },
            {
              id: 'report',
              label: copy.video.report,
              icon: Flag,
              onSelect: () => actions.onReport(video),
            },
          ]}
        />
      )}
    </article>
  );
}

/**
 * カードを並べる枠。grid は PC で3列、list は columns で列数を選ぶ（スマホはどちらも1列）。
 * grid-cols-1 を省くと、長い曲名が列を押し広げて画面からはみ出す。
 */
export function VideoGrid({
  layout,
  columns = 1,
  children,
}: {
  layout: 'grid' | 'list';
  columns?: 1 | 2;
  children: ReactNode;
}) {
  return (
    <div
      className={cx(
        'grid grid-cols-1 gap-3',
        layout === 'grid' ? 'sm:grid-cols-2 lg:grid-cols-3' : columns === 2 && 'lg:grid-cols-2',
      )}
    >
      {children}
    </div>
  );
}

export function VideoCardSkeleton({ layout }: { layout: 'grid' | 'list' }) {
  const grid = layout === 'grid';
  return (
    <div
      className={cx(
        'rounded-control border border-border',
        grid ? 'flex flex-col' : 'flex items-center gap-3 p-3',
      )}
    >
      <Skeleton
        className={
          grid
            ? 'aspect-[316/136] rounded-b-none'
            : 'h-[50px] w-[88px] shrink-0 lg:h-[63px] lg:w-28'
        }
      />
      <div className={cx('flex flex-1 flex-col gap-2', grid && 'p-3')}>
        <Skeleton className="h-5 w-3/4" />
        <Skeleton className="h-3.5 w-1/2" />
        <Skeleton className="h-5 w-24" />
      </div>
    </div>
  );
}

'use client';

import type { Instrument, VideoSummary } from '@tabtube/shared';
import {
  ChevronDown,
  Ellipsis,
  ExternalLink,
  Flag,
  Heart,
  Keyboard,
  ListPlus,
  Maximize2,
  Minimize2,
  Pencil,
  Plus,
} from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { IconButton } from '@/components/ui/IconButton';
import { Menu } from '@/components/ui/Menu';
import { Skeleton } from '@/components/ui/States';
import type { VideoCardActions } from '@/components/VideoCard';
import { copy } from '@/lib/copy';
import { cx } from '@/lib/cx';
import { INSTRUMENT_VIEW } from '@/lib/instruments';
import { artistHref } from '@/lib/links';
import { player } from '@/lib/player/controller';
import { largeVideoSetting } from '@/lib/player/large';
import { playerUi } from '@/lib/player/ui';
import { useStoredValue } from '@/lib/stored-value';
import { useIsDesktop } from '@/lib/use-url';

interface InfoCardProps {
  className: string;
  video: VideoSummary | undefined;
  instrument: Instrument | null;
  isFavorite: boolean;
  actions: VideoCardActions;
  onInstrument: (instrument: Instrument) => void;
  /** 登録者と管理者は編集、それ以外は楽器の追加。まだわからなければ出さない */
  manage: 'edit' | 'instruments' | null;
  onManage: (type: 'edit' | 'instruments') => void;
}

export function InfoCard({
  className,
  video,
  instrument,
  isFavorite,
  actions,
  onInstrument,
  manage,
  onManage,
}: InfoCardProps) {
  const instrumentRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState<'instrument' | 'menu' | null>(null);
  const desktop = useIsDesktop();
  const large = useStoredValue(largeVideoSetting) === 'on';
  const layout =
    'flex items-center gap-x-4 gap-y-3 max-lg:flex-wrap max-lg:border-b max-lg:border-border max-lg:bg-bg max-lg:px-4 max-lg:py-3 lg:h-12';

  if (!video || !instrument) {
    return (
      <section className={cx(layout, className)}>
        <Skeleton className="h-10 w-60" />
      </section>
    );
  }
  return (
    <section className={cx(layout, 'phone-landscape:col-start-2', className)}>
      <div className="min-w-0 flex-1 max-lg:basis-full lg:flex lg:items-baseline lg:gap-3">
        <h1
          title={video.songTitle}
          className="truncate text-[20px] leading-tight font-bold lg:text-title lg:leading-7"
        >
          {video.songTitle}
        </h1>
        <p className="flex min-w-0 text-body leading-5 lg:max-w-1/3 lg:shrink-0 lg:text-item">
          <Link
            href={artistHref(video.artist.id)}
            title={video.artist.name}
            className="truncate text-accent hover:underline max-lg:py-1"
          >
            {video.artist.name}
          </Link>
        </p>
      </div>
      <div className="flex shrink-0 gap-2">
        <IconButton
          icon={large ? Minimize2 : Maximize2}
          size={44}
          label={large ? copy.player.shrink : copy.player.enlarge}
          aria-pressed={large}
          className="max-lg:hidden"
          onClick={() => largeVideoSetting.set(large ? 'off' : 'on')}
        />
        <button
          ref={instrumentRef}
          type="button"
          aria-label={`${copy.player.instrument}：${INSTRUMENT_VIEW[instrument].label}`}
          aria-haspopup="menu"
          aria-expanded={open === 'instrument'}
          onClick={() => setOpen(open === 'instrument' ? null : 'instrument')}
          className="inline-flex h-11 items-center gap-2 rounded-control border border-accent/30 bg-accent-subtle px-3 text-body font-bold text-accent"
        >
          <ChevronDown size={14} aria-hidden />
          {INSTRUMENT_VIEW[instrument].label}
        </button>
        <IconButton
          icon={Heart}
          size={44}
          label={`${isFavorite ? copy.video.unfavorite : copy.video.favorite}（F）`}
          aria-pressed={isFavorite}
          className={isFavorite ? '[&>svg]:fill-danger [&>svg]:text-danger' : undefined}
          onClick={() => actions.onToggleFavorite(video)}
        />
        <IconButton
          icon={ListPlus}
          size={44}
          label={copy.video.addToPlaylist}
          onClick={() => actions.onAddToPlaylist(video, instrument)}
        />
        <IconButton
          ref={menuRef}
          icon={Ellipsis}
          size={44}
          label={copy.player.menu}
          aria-haspopup="menu"
          aria-expanded={open === 'menu'}
          onClick={() => setOpen(open === 'menu' ? null : 'menu')}
        />
      </div>
      {open === 'instrument' && (
        <Menu
          label={copy.player.instrument}
          anchorRef={instrumentRef}
          align="start" // 右の列の中に収め、動画に重ねない
          onClose={() => setOpen(null)}
          items={video.instruments.map((i) => ({
            id: i,
            label: INSTRUMENT_VIEW[i].label,
            checked: i === instrument,
            onSelect: () => onInstrument(i),
          }))}
        />
      )}
      {open === 'menu' && (
        <Menu
          label={copy.player.menu}
          anchorRef={menuRef}
          onClose={() => setOpen(null)}
          items={[
            ...(manage
              ? [
                  {
                    id: 'manage',
                    label: manage === 'edit' ? copy.video.edit : copy.video.addInstrument,
                    icon: manage === 'edit' ? Pencil : Plus,
                    onSelect: () => onManage(manage),
                  },
                ]
              : []),
            {
              id: 'report',
              label: copy.video.report,
              icon: Flag,
              onSelect: () => actions.onReport(video),
            },
            {
              id: 'youtube',
              label: copy.player.openYouTube,
              icon: ExternalLink,
              onSelect: () => {
                player.pause();
                window.open(
                  `https://www.youtube.com/watch?v=${video.youtubeId}`,
                  '_blank',
                  'noreferrer',
                );
              },
            },
            // スマホにはキーボードがないので出さない
            ...(desktop
              ? [
                  {
                    id: 'shortcuts',
                    label: copy.player.help,
                    icon: Keyboard,
                    onSelect: () => {
                      player.pause();
                      playerUi.set({ help: true });
                    },
                  },
                ]
              : []),
          ]}
        />
      )}
    </section>
  );
}

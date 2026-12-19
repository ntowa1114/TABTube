'use client';

import type { Instrument } from '@tabtube/shared';
import { ArrowLeft, ArrowRight, ChevronDown } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Menu } from '@/components/ui/Menu';
import { InlineError, Skeleton } from '@/components/ui/States';
import { copy } from '@/lib/copy';
import { cx } from '@/lib/cx';
import { autoplaySetting } from '@/lib/player/autoplay';
import { useStoredValue } from '@/lib/stored-value';
import { usePlaylist } from '@/lib/use-playlists';
import { replaceQuery } from '@/lib/use-url';

/** プレイリストを順番に練習するときの、今の曲と前後の曲 */
export function useSetlist(
  playlistId: string | null,
  now: { youtubeId: string; instrument: Instrument | null },
) {
  const query = usePlaylist(playlistId);
  const items = query.data?.items ?? [];
  const exact = items.findIndex(
    (i) => i.youtubeId === now.youtubeId && i.instrument === now.instrument,
  );
  const index = exact >= 0 ? exact : items.findIndex((i) => i.youtubeId === now.youtubeId);
  type Item = (typeof items)[number];
  return {
    query,
    items,
    index,
    /** 見られなくなった動画は飛ばす */
    neighbor: (direction: -1 | 1): Item | undefined =>
      direction === 1
        ? items.slice(index + 1).find((i) => i.video)
        : items.slice(0, Math.max(0, index)).findLast((i) => i.video),
    /** 曲を移っても自動では再生しない（連続再生のときだけ、先に player.playNext を呼ぶ） */
    open: (item: Item) => replaceQuery({ v: item.youtubeId, i: item.instrument, t: null }),
  };
}

export function SetlistCard({
  className,
  setlist,
}: {
  className: string;
  setlist: ReturnType<typeof useSetlist>;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const { query, items, index, neighbor } = setlist;
  const prev = neighbor(-1);
  const next = neighbor(1);
  const t = copy.player;

  if (!query.data) {
    return (
      <section className={cx('p-4', className)}>
        {query.error ? (
          <InlineError
            message={'code' in query.error ? query.error.message : copy.errors.server}
            onRetry={() => void query.refetch()}
          />
        ) : (
          <Skeleton className="h-16" />
        )}
      </section>
    );
  }
  return (
    <section className={cx('flex flex-col gap-2 p-4', className)}>
      <div className="flex items-center justify-between gap-3 text-body font-bold">
        <h2 className="truncate">{query.data.name}</h2>
        <button
          ref={ref}
          type="button"
          aria-label={t.setlist}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="tabular inline-flex h-8 shrink-0 items-center gap-1.5 rounded-control px-2 hover:bg-surface pointer-coarse:h-11"
        >
          {index >= 0 ? index + 1 : '-'} / {items.length}
          <ChevronDown size={14} aria-hidden />
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="secondary"
          icon={ArrowLeft}
          title={`${t.prev}（P）`}
          disabled={!prev}
          onClick={() => prev && setlist.open(prev)}
        >
          {t.prev}
        </Button>
        <Button
          variant="secondary"
          icon={ArrowRight}
          title={`${t.next}（N）`}
          disabled={!next}
          onClick={() => next && setlist.open(next)}
        >
          {t.next}
        </Button>
      </div>
      <AutoplaySwitch />
      {open && (
        <Menu
          label={t.setlist}
          anchorRef={ref}
          onClose={() => setOpen(false)}
          items={items.flatMap((item, i) =>
            item.video
              ? {
                  id: item.itemId,
                  label: `${i + 1}. ${item.video.songTitle}`,
                  checked: i === index,
                  onSelect: () => setlist.open(item),
                }
              : [],
          )}
        />
      )}
    </section>
  );
}

function AutoplaySwitch() {
  const on = useStoredValue(autoplaySetting) === 'on';
  const t = copy.player;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      title={t.autoplayHint}
      onClick={() => autoplaySetting.set(on ? 'off' : 'on')}
      className="flex min-h-9 items-center justify-between gap-3 rounded-control text-left text-body pointer-coarse:min-h-11"
    >
      {t.autoplay}
      <span
        aria-hidden
        className={cx(
          'flex h-6 w-10 shrink-0 items-center rounded-pill p-0.5 transition-colors duration-150',
          on ? 'bg-action' : 'bg-muted',
        )}
      >
        <span
          className={cx(
            'size-5 rounded-pill bg-on-action transition-transform duration-150 ease-standard',
            on && 'translate-x-4',
          )}
        />
      </span>
    </button>
  );
}

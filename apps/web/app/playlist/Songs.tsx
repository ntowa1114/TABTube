'use client';

import { INSTRUMENTS, type Instrument } from '@tabtube/shared';
import { Ellipsis, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState, type ReactNode } from 'react';
import { InstrumentBadge } from '@/components/InstrumentBadge';
import { InstrumentSelect } from '@/components/InstrumentSelect';
import { Thumbnail } from '@/components/Thumbnail';
import { Grip } from '@/components/ui/Grip';
import { IconButton } from '@/components/ui/IconButton';
import { Menu } from '@/components/ui/Menu';
import { copy } from '@/lib/copy';
import { cx } from '@/lib/cx';
import { watchHref } from '@/lib/links';
import { useLibrary } from '@/lib/use-library';
import type { Playlist, PlaylistItem, usePlaylistMutations } from '@/lib/use-playlists';
import { useSortable } from '@/lib/use-sortable';

const t = copy.playlist;

interface RowProps {
  playlistId: string;
  item: PlaylistItem;
  number: number;
  dragging?: boolean;
  before?: ReactNode;
  instrument: ReactNode;
  after?: ReactNode;
}

function Row({ playlistId, item, number, dragging, before, instrument, after }: RowProps) {
  const { youtubeId, video } = item;
  return (
    <li
      className={cx(
        'relative flex min-h-17 items-center gap-2 border-b border-border py-2 pr-1 last:border-b-0',
        !before && 'pl-3',
        dragging ? 'bg-accent-subtle' : 'hover:bg-surface',
      )}
    >
      {before && <div className="relative z-10 flex">{before}</div>}
      <span className="tabular hidden w-6 shrink-0 text-meta text-muted sm:block">
        {String(number).padStart(2, '0')}
      </span>
      <Thumbnail
        youtubeId={youtubeId}
        className={cx('h-[45px] w-20 shrink-0 rounded-[4px]', !video && 'opacity-50')}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 pl-1 lg:flex-row lg:items-center lg:gap-4">
        <div className="min-w-0 flex-1">
          {video ? (
            <Link
              href={watchHref(youtubeId, item.instrument, playlistId)}
              title={video.songTitle}
              className="block truncate text-body font-bold after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-accent"
            >
              {video.songTitle}
            </Link>
          ) : (
            <p className="text-body text-muted">{copy.player.unavailableTitle}</p>
          )}
          {video && <p className="truncate text-meta text-muted">{video.artist.name}</p>}
        </div>
        {video && <div className="relative z-10 flex">{instrument}</div>}
      </div>
      {after && <div className="relative z-10 flex">{after}</div>}
    </li>
  );
}

const listClass = 'rounded-control border border-border';

export function SharedSongs({ playlist }: { playlist: Playlist }) {
  return (
    <ol className={listClass}>
      {playlist.items.map((item, i) => (
        <Row
          key={item.itemId}
          playlistId={playlist.id}
          item={item}
          number={i + 1}
          instrument={<InstrumentBadge instrument={item.instrument} />}
        />
      ))}
    </ol>
  );
}

interface EditableSongsProps {
  playlist: Playlist;
  mutations: Pick<ReturnType<typeof usePlaylistMutations>, 'updateItem' | 'removeItem'>;
}

/** 並べ替え、練習する楽器の変更、削除 */
export function EditableSongs({ playlist, mutations }: EditableSongsProps) {
  const { updateItem, removeItem } = mutations;
  const { data: library } = useLibrary();
  const { listRef, order, grip } = useSortable(
    playlist.items,
    ({ itemId }, pos) => updateItem.mutate({ itemId, pos }),
    { scroll: true },
  );
  return (
    <ol ref={listRef} className={listClass}>
      {order.map(({ item, index, dragging }, shown) => {
        const name = item.video?.songTitle ?? copy.player.unavailableTitle;
        const own = library?.videoById.get(item.youtubeId)?.instruments ?? [];
        // あとから外された楽器でも、今の選択は見せる
        const options = INSTRUMENTS.filter((i) => i === item.instrument || own.includes(i));
        return (
          <Row
            key={item.itemId}
            playlistId={playlist.id}
            item={item}
            number={shown + 1}
            dragging={dragging}
            before={<Grip name={name} {...grip(index)} />}
            instrument={
              <InstrumentSelect
                label={t.instrumentOf(name)}
                value={item.instrument}
                options={options}
                onChange={(instrument: Instrument) =>
                  updateItem.mutate({ itemId: item.itemId, instrument })
                }
              />
            }
            after={<RowMenu name={name} onRemove={() => removeItem.mutate(item)} />}
          />
        );
      })}
    </ol>
  );
}

function RowMenu({ name, onRemove }: { name: string; onRemove: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <IconButton
        ref={ref}
        plain
        size={32}
        icon={Ellipsis}
        label={t.menu(name)}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      />
      {open && (
        <Menu
          label={t.menu(name)}
          anchorRef={ref}
          onClose={() => setOpen(false)}
          items={[
            { id: 'remove', label: t.remove, icon: Trash2, danger: true, onSelect: onRemove },
          ]}
        />
      )}
    </>
  );
}

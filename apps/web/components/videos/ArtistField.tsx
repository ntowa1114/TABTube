'use client';

import { useId, useState, type KeyboardEvent } from 'react';
import { TextField } from '@/components/ui/Form';
import { copy } from '@/lib/copy';
import { cx } from '@/lib/cx';
import { suggestArtists, type Library, type LibraryArtist } from '@/lib/library';

interface ArtistFieldProps {
  library: Library | undefined;
  value: { id: string | null; name: string };
  /** 登録に使う既存のアーティスト。なければ新しく作る */
  resolved: { id: string; name: string } | null;
  auto: boolean;
  error?: string;
  onChange: (value: { id: string | null; name: string }) => void;
}

/** 既存のアーティストを候補に出す入力欄。読みや別名でも探せる */
export function ArtistField({ library, value, resolved, auto, error, onChange }: ArtistFieldProps) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const options =
    open && library && value.id === null ? suggestArtists(library, value.name, 8) : [];
  const t = copy.register;

  const pick = (artist: LibraryArtist) => {
    onChange({ id: artist.id, name: artist.name });
    setOpen(false);
    setActive(-1);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (options.length === 0) return setOpen(true);
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive(
        (active + step + options.length + (active < 0 && step < 0 ? 1 : 0)) % options.length,
      );
    } else if (e.key === 'Enter' && options[active]) {
      e.preventDefault();
      pick(options[active]);
    } else if (e.key === 'Escape' && options.length > 0) {
      // 候補だけを閉じ、ダイアログは残す
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    }
  };

  const typed = value.name.trim();
  const hint =
    typed === '' || !library ? undefined : !resolved ? (
      <span className="rounded-pill bg-accent-subtle px-2 py-0.5 text-accent">{t.newArtist}</span>
    ) : resolved.name !== typed ? (
      t.sameArtist(resolved.name)
    ) : undefined;

  return (
    <div className="relative">
      <TextField
        label={t.artist}
        required
        auto={auto}
        error={error}
        hint={hint}
        autoComplete="off"
        maxLength={100}
        value={value.name}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={options.length > 0}
        aria-controls={options.length > 0 ? listId : undefined}
        aria-activedescendant={options[active] ? `${listId}-${active}` : undefined}
        onChange={(e) => {
          onChange({ id: null, name: e.target.value });
          setOpen(true);
          setActive(-1);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
      />
      {options.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          aria-label={t.artistOptions}
          className="absolute inset-x-0 top-[calc(100%+4px)] z-10 max-h-52 overflow-y-auto rounded-control border border-border bg-bg p-1 shadow-overlay"
        >
          {options.map((artist, i) => (
            <li
              key={artist.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              // 入力欄からフォーカスを外さない（外れると、押す前に候補が閉じる）
              onPointerDown={(e) => e.preventDefault()}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(artist)}
              className={cx(
                'flex min-h-9 cursor-pointer items-center justify-between gap-3 rounded-control px-3 text-body hover:bg-surface pointer-coarse:min-h-11',
                i === active && 'bg-accent-subtle',
              )}
            >
              <span className="truncate">{artist.name}</span>
              <span className="shrink-0 text-meta text-muted">
                {copy.library.count(artist.videoCount)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

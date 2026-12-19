'use client';

import { PLAYLIST_LIMIT } from '@tabtube/shared';
import { Plus } from 'lucide-react';
import { useState, type ComponentProps } from 'react';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Form';
import { copy } from '@/lib/copy';
import { errorMessage, useCreatePlaylist, type PlaylistEntry } from '@/lib/use-playlists';

interface NewPlaylistProps {
  /** 今ある数。上限なら作れない */
  count: number;
  variant: ComponentProps<typeof Button>['variant'];
  onCreated: (playlist: PlaylistEntry) => void;
}

/** 「新しいプレイリスト」。押すとその場が入力欄になり、Enter で作る */
export function NewPlaylist({ count, variant, onCreated }: NewPlaylistProps) {
  const [name, setName] = useState<string | null>(null);
  const create = useCreatePlaylist();
  const full = count >= PLAYLIST_LIMIT;

  if (name === null || full) {
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Button variant={variant} icon={Plus} disabled={full} onClick={() => setName('')}>
          {copy.playlist.create}
        </Button>
        {full && <p className="text-meta text-muted">{copy.playlist.limit(PLAYLIST_LIMIT)}</p>}
      </div>
    );
  }
  return (
    <form
      className="flex w-full items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim() || create.isPending) return;
        create.mutate(name.trim(), {
          onSuccess: (playlist) => {
            setName(null);
            onCreated(playlist);
          },
        });
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        // ダイアログは閉じずに、入力だけをやめる
        e.preventDefault();
        e.stopPropagation();
        setName(null);
      }}
    >
      <div className="min-w-0 flex-1">
        <TextField
          label={copy.playlist.name}
          autoFocus
          maxLength={50}
          value={name}
          error={create.error ? errorMessage(create.error) : undefined}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <Button
        variant="primary"
        type="submit"
        loading={create.isPending}
        disabled={!name.trim()}
        className={create.error ? 'h-11! self-center lg:h-10!' : 'h-11! lg:h-10!'}
      >
        {copy.playlist.submitCreate}
      </Button>
    </form>
  );
}

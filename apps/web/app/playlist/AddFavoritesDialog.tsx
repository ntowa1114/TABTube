'use client';

import { PLAYLIST_ITEM_LIMIT } from '@tabtube/shared';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { ChoiceRow } from '@/components/ui/Form';
import { EmptyState, InlineError, Skeleton } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { copy } from '@/lib/copy';
import { useLibrary } from '@/lib/use-library';
import { useFavoriteIds } from '@/lib/use-me';
import { errorMessage, type Playlist, type usePlaylistMutations } from '@/lib/use-playlists';

const t = copy.playlist;

interface AddFavoritesDialogProps {
  playlist: Playlist;
  addMany: ReturnType<typeof usePlaylistMutations>['addMany'];
  onClose: () => void;
}

/** お気に入りから選んで、まとめて追加する。選んだ順に並ぶ */
export function AddFavoritesDialog({ playlist, addMany, onClose }: AddFavoritesDialogProps) {
  const toast = useToast();
  const { data: library } = useLibrary();
  const favorites = useFavoriteIds();
  const [picked, setPicked] = useState<readonly string[]>([]);
  const inside = new Set(playlist.items.map((i) => i.youtubeId));
  const videos =
    library &&
    favorites.data?.flatMap((id) => (inside.has(id) ? [] : (library.videoById.get(id) ?? [])));
  // 途中まで入って失敗したとき、入った分は外す
  const rest = picked.filter((id) => !inside.has(id));
  const full = inside.size + rest.length >= PLAYLIST_ITEM_LIMIT;

  const submit = () =>
    addMany.mutate(
      rest.map((youtubeId) => ({
        youtubeId,
        instrument: library?.videoById.get(youtubeId)?.instruments[0] ?? 'other',
      })),
      {
        onSuccess: () => {
          toast({ message: t.added });
          onClose();
        },
      },
    );

  return (
    <Dialog
      title={t.addFavorites}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {copy.cancel}
          </Button>
          <Button
            variant="primary"
            disabled={rest.length === 0}
            loading={addMany.isPending}
            onClick={submit}
          >
            {t.addCount(rest.length)}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {addMany.error && <InlineError message={errorMessage(addMany.error)} />}
        {favorites.error && !favorites.data ? (
          <InlineError
            message={errorMessage(favorites.error)}
            onRetry={() => void favorites.refetch()}
          />
        ) : !videos ? (
          <Skeleton className="h-40" />
        ) : videos.length === 0 ? (
          <EmptyState title={t.favoritesNone}>
            {favorites.data?.length ? t.favoritesNoneHint : copy.me.noFavoritesHint}
          </EmptyState>
        ) : (
          <>
            {videos.map(({ youtubeId, songTitle, artist }) => {
              const checked = rest.includes(youtubeId);
              return (
                <ChoiceRow
                  key={youtubeId}
                  type="checkbox"
                  label={songTitle}
                  description={artist.name}
                  checked={checked}
                  disabled={addMany.isPending || (full && !checked)}
                  onChange={() =>
                    setPicked(
                      checked ? rest.filter((id) => id !== youtubeId) : [...rest, youtubeId],
                    )
                  }
                />
              );
            })}
            {full && <p className="text-meta text-muted">{t.itemLimit(PLAYLIST_ITEM_LIMIT)}</p>}
          </>
        )}
      </div>
    </Dialog>
  );
}

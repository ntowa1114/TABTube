import type { VideoSummary } from '@tabtube/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { usePendingAction, useRequireAuth } from '@/components/auth/AuthProvider';
import { useToast } from '@/components/ui/Toast';
import type { VideoCardActions } from '@/components/VideoCard';
import { addTargetOn } from './add-target';
import { api, unwrap } from './api/client';
import { copy } from './copy';
import { meKeys, useFavoriteIds } from './use-me';
import { errorMessage, useToggleInPlaylist } from './use-playlists';
import { openVideoDialog } from './video-dialog';

const NONE: ReadonlySet<string> = new Set();

/** 通信の完了を待たずに画面を変え、失敗したときだけ元に戻す */
function useSetFavorite() {
  const client = useQueryClient();
  const toast = useToast();
  return useMutation({
    // 続けて押されても、押した順に送る
    scope: { id: 'favorites' },
    mutationFn: ({ youtubeId, on }: { youtubeId: string; on: boolean }) => {
      const target = api.me.favorites[':youtubeId'];
      const args = { param: { youtubeId } };
      return on ? unwrap(target.$put(args)) : unwrap(target.$delete(args));
    },
    onMutate: async ({ youtubeId, on }) => {
      await client.cancelQueries({ queryKey: meKeys.favorites });
      apply(youtubeId, on);
    },
    onError: (_error, { youtubeId, on }) => {
      apply(youtubeId, !on);
      toast({ message: copy.errors.saveFailed, tone: 'error' });
    },
  });

  function apply(youtubeId: string, on: boolean) {
    client.setQueryData<string[]>(meKeys.favorites, (ids) => {
      const rest = (ids ?? []).filter((id) => id !== youtubeId);
      return on ? [youtubeId, ...rest] : rest;
    });
  }
}

/** 動画カードの操作。1画面で1回だけ使う（ログインから戻ったときの続きもここで実行する） */
export function useVideoActions(): { favoriteIds: ReadonlySet<string>; actions: VideoCardActions } {
  const requireAuth = useRequireAuth();
  const toast = useToast();
  const { data } = useFavoriteIds();
  const { mutate } = useSetFavorite();
  const { mutate: addTo } = useToggleInPlaylist();
  const favoriteIds = useMemo(() => (data ? new Set(data) : NONE), [data]);

  const add = useCallback(
    (youtubeId: string) => {
      mutate({ youtubeId, on: true });
      toast({ message: copy.toast.favorited });
    },
    [mutate, toast],
  );
  usePendingAction('toggleFavorite', ({ youtubeId }) => add(youtubeId));

  const actions = useMemo<VideoCardActions>(
    () => ({
      onToggleFavorite: ({ youtubeId }: VideoSummary) => {
        if (!requireAuth({ type: 'toggleFavorite', youtubeId })) return;
        if (!favoriteIds.has(youtubeId)) return add(youtubeId);
        mutate({ youtubeId, on: false });
        toast({
          message: copy.toast.unfavorited,
          tone: 'removed',
          onUndo: () => mutate({ youtubeId, on: true }),
        });
      },
      onAddToPlaylist: ({ youtubeId }, instrument) => {
        if (!requireAuth({ type: 'addToPlaylist', youtubeId, instrument })) return;
        const target = addTargetOn(window.location.pathname);
        if (!target) return openVideoDialog({ type: 'playlists', youtubeId, instrument });
        addTo(
          { playlistId: target.id, youtubeId, instrument },
          {
            onSuccess: () => toast({ message: copy.playlist.addedTo(target.name) }),
            onError: (error) => toast({ message: errorMessage(error), tone: 'error' }),
          },
        );
      },
      onReport: ({ youtubeId }) => {
        if (requireAuth({ type: 'report', youtubeId }))
          openVideoDialog({ type: 'report', youtubeId });
      },
    }),
    [requireAuth, favoriteIds, add, addTo, mutate, toast],
  );
  return { favoriteIds, actions };
}

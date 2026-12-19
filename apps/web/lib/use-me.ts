import type { HistoryEntry } from '@tabtube/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/components/auth/AuthProvider';
import { useToast } from '@/components/ui/Toast';
import { api, unwrap } from './api/client';
import { copy } from './copy';
import { readGuestHistory } from './history';

export const meKeys = {
  favorites: ['me', 'favorites'],
  history: ['me', 'history'],
  guestHistory: ['guest', 'history'],
  uploads: ['me', 'uploads'],
  loops: (youtubeId: string) => ['me', 'loops', youtubeId],
} as const;

export function useFavoriteIds() {
  const { status } = useAuth();
  return useQuery({
    queryKey: meKeys.favorites,
    queryFn: async () => (await unwrap(api.me.favorites.$get())).youtubeIds,
    enabled: status === 'signedIn',
  });
}

/** 再生履歴（新しい順）。ログイン中はサーバー、未ログインはこの端末 */
export function useHistory() {
  const { status } = useAuth();
  const signedIn = status === 'signedIn';
  return useQuery({
    queryKey: signedIn ? meKeys.history : meKeys.guestHistory,
    queryFn: async () =>
      signedIn ? (await unwrap(api.me.history.$get())).items : readGuestHistory(),
    enabled: status !== 'loading',
    staleTime: signedIn ? 60_000 : 0,
  });
}

/** その動画に保存した区間。未ログインなら読まない */
export function useLoops(youtubeId: string | undefined) {
  const { status } = useAuth();
  return useQuery({
    queryKey: meKeys.loops(youtubeId ?? ''),
    queryFn: async () => (await unwrap(api.me.loops.$get({ query: { v: youtubeId! } }))).items,
    enabled: status === 'signedIn' && youtubeId !== undefined,
  });
}

/** 履歴の1件削除とすべて削除（ログイン中だけ） */
export function useHistoryMutations() {
  const client = useQueryClient();
  const toast = useToast();
  const queryKey = meKeys.history;
  const removeOne = useMutation({
    mutationFn: (youtubeId: string) =>
      unwrap(api.me.history[':youtubeId'].$delete({ param: { youtubeId } })),
    onMutate: async (youtubeId) => {
      await client.cancelQueries({ queryKey });
      client.setQueryData<HistoryEntry[]>(queryKey, (list) =>
        list?.filter((e) => e.youtubeId !== youtubeId),
      );
    },
    onError: () => {
      toast({ message: copy.errors.saveFailed, tone: 'error' });
      void client.invalidateQueries({ queryKey });
    },
  });
  const clear = useMutation({
    mutationFn: () => unwrap(api.me.history.$delete()),
    onSuccess: () => client.setQueryData<HistoryEntry[]>(queryKey, []),
  });
  return { removeOne, clear };
}

/** 自分が登録した動画（新しい順） */
export function useUploads() {
  return useQuery({
    queryKey: meKeys.uploads,
    queryFn: async () => (await unwrap(api.me.uploads.$get())).items,
  });
}

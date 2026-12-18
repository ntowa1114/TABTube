import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/components/auth/AuthProvider';
import { api, unwrap } from './api/client';
import { readGuestHistory } from './history';

export const meKeys = {
  favorites: ['me', 'favorites'],
  history: ['me', 'history'],
  guestHistory: ['guest', 'history'],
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

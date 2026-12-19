import { type Instrument, type PlaylistVisibility } from '@tabtube/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { InferResponseType } from 'hono/client';
import { useAuth } from '@/components/auth/AuthProvider';
import { useToast } from '@/components/ui/Toast';
import { api, unwrap } from './api/client';
import { copy } from './copy';

export type PlaylistEntry = InferResponseType<typeof api.me.playlists.$get, 200>['items'][number];
export type Playlist = InferResponseType<(typeof api.playlists)[':id']['$get'], 200>;
export type PlaylistItem = Playlist['items'][number];
type Inside = { playlistId: string; itemId: string };

const keys = {
  list: ['me', 'playlists'],
  inside: (youtubeId: string) => ['me', 'playlists-with', youtubeId],
  detail: (id: string) => ['playlist', id],
};

/** 本人のプレイリスト（更新が新しい順） */
export function useMyPlaylists() {
  const { status } = useAuth();
  return useQuery({
    queryKey: keys.list,
    queryFn: async () => (await unwrap(api.me.playlists.$get())).items,
    enabled: status === 'signedIn',
  });
}

/** その動画が入っているプレイリストと、曲の ID */
export function usePlaylistsWith(youtubeId: string) {
  return useQuery({
    queryKey: keys.inside(youtubeId),
    queryFn: async () =>
      (await unwrap(api.me.playlists.with[':youtubeId'].$get({ param: { youtubeId } }))).items,
    staleTime: 0,
  });
}

/** 自分のものか、共有されたもの。ログインしているかどうかで結果が変わる */
export function usePlaylist(id: string | null) {
  const { status } = useAuth();
  return useQuery({
    queryKey: [...keys.detail(id ?? ''), status],
    queryFn: () => unwrap(api.playlists[':id'].$get({ param: { id: id! } })),
    enabled: id !== null && status !== 'loading',
  });
}

export const errorMessage = (error: Error) =>
  'code' in error ? error.message : copy.errors.saveFailed;

export function useCreatePlaylist() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => unwrap(api.playlists.$post({ json: { name } })),
    onSuccess: (entry) =>
      client.setQueryData<PlaylistEntry[]>(keys.list, (list) => list && [entry, ...list]),
  });
}

/** 開いている動画を、1つのプレイリストに入れる・外す（M-04 と「曲を探して追加」） */
export function useToggleInPlaylist() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      playlistId: string;
      youtubeId: string;
      instrument: Instrument;
      /** 渡すと外す */
      itemId?: string;
    }): Promise<Inside | null> => {
      const { playlistId: id, youtubeId, instrument, itemId } = input;
      if (itemId) {
        await unwrap(api.playlists[':id'].items[':itemId'].$delete({ param: { id, itemId } }));
        return null;
      }
      const item = await unwrap(
        api.playlists[':id'].items.$post({ param: { id }, json: { youtubeId, instrument } }),
      );
      return { playlistId: id, itemId: item.itemId };
    },
    onSuccess: (added, { playlistId, youtubeId }) => {
      client.setQueryData<Inside[]>(keys.inside(youtubeId), (list) =>
        list?.filter((i) => i.playlistId !== playlistId).concat(added ?? []),
      );
      client.setQueryData<PlaylistEntry[]>(keys.list, (list) =>
        list?.map((p) =>
          p.id === playlistId ? { ...p, itemCount: p.itemCount + (added ? 1 : -1) } : p,
        ),
      );
      // 開いているダイアログの並びが変わらないよう、一覧は次に開いたときに読み直す
      void client.invalidateQueries({ queryKey: keys.list, refetchType: 'none' });
      void client.invalidateQueries({ queryKey: keys.detail(playlistId) });
    },
  });
}

const byPos = (a: PlaylistItem, b: PlaylistItem) => (a.pos < b.pos ? -1 : a.pos > b.pos ? 1 : 0);

/** 自分のプレイリスト1つの編集。先に画面へ反映し、失敗したら読み直す */
export function usePlaylistMutations(id: string) {
  const client = useQueryClient();
  const toast = useToast();
  const queryKey = [...keys.detail(id), 'signedIn'];
  const scope = { id: `playlist-${id}` };
  const edit = async (change: (playlist: Playlist) => Partial<Playlist>) => {
    await client.cancelQueries({ queryKey });
    client.setQueryData<Playlist>(queryKey, (p) => p && { ...p, ...change(p) });
  };
  const onError = (error: Error) => {
    toast({ message: errorMessage(error), tone: 'error' });
    void client.invalidateQueries({ queryKey });
  };
  const refreshList = () => void client.invalidateQueries({ queryKey: keys.list });
  const param = { id };

  const update = useMutation({
    scope,
    mutationFn: (json: { name?: string; visibility?: PlaylistVisibility }) =>
      unwrap(api.playlists[':id'].$patch({ param, json })),
    onMutate: ({ name }) => edit(() => (name ? { name } : {})),
    onSuccess: ({ name, visibility }) => edit(() => ({ name, visibility })),
    onError,
    onSettled: refreshList,
  });
  const updateItem = useMutation({
    scope,
    mutationFn: ({ itemId, ...json }: { itemId: string; pos?: string; instrument?: Instrument }) =>
      unwrap(api.playlists[':id'].items[':itemId'].$patch({ param: { id, itemId }, json })),
    onMutate: ({ itemId, ...patch }) =>
      edit(({ items }) => ({
        items: items.map((i) => (i.itemId === itemId ? { ...i, ...patch } : i)).sort(byPos),
      })),
    onError,
    onSettled: refreshList,
  });
  /** pos を渡すと、その位置に戻す（削除の取り消し） */
  const restore = useMutation({
    scope,
    mutationFn: async ({ youtubeId, instrument, pos }: PlaylistItem) => {
      const { itemId } = await unwrap(
        api.playlists[':id'].items.$post({ param, json: { youtubeId, instrument } }),
      );
      await unwrap(
        api.playlists[':id'].items[':itemId'].$patch({ param: { id, itemId }, json: { pos } }),
      );
    },
    onError,
    onSettled: () => {
      refreshList();
      return client.invalidateQueries({ queryKey });
    },
  });
  const removeItem = useMutation({
    scope,
    mutationFn: ({ itemId }: PlaylistItem) =>
      unwrap(api.playlists[':id'].items[':itemId'].$delete({ param: { id, itemId } })),
    onMutate: ({ itemId }) =>
      edit(({ items }) => ({ items: items.filter((i) => i.itemId !== itemId) })),
    onSuccess: (_data, item) =>
      toast({
        message: copy.playlist.removed,
        tone: 'removed',
        // 見られなくなった動画は、入れ直せないことがある
        onUndo: item.video ? () => restore.mutate(item) : undefined,
      }),
    onError,
    onSettled: refreshList,
  });
  /** 1曲ずつ順番に入れる（並び順の値が前の曲で決まるため） */
  const addMany = useMutation({
    scope,
    mutationFn: async (songs: { youtubeId: string; instrument: Instrument }[]) => {
      for (const json of songs) await unwrap(api.playlists[':id'].items.$post({ param, json }));
    },
    // 途中で失敗しても、入った分は見せる
    onSettled: () => {
      refreshList();
      return client.invalidateQueries({ queryKey });
    },
  });
  const remove = useMutation({
    scope,
    mutationFn: () => unwrap(api.playlists[':id'].$delete({ param })),
    onSuccess: () => {
      client.setQueryData<PlaylistEntry[]>(keys.list, (list) => list?.filter((p) => p.id !== id));
      refreshList();
    },
  });
  return { update, updateItem, removeItem, addMany, remove };
}

/** 共有されたプレイリストを、自分のものとして複製する */
export function useCopyPlaylist() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => unwrap(api.playlists[':id'].copy.$post({ param: { id } })),
    onSuccess: () => void client.invalidateQueries({ queryKey: keys.list }),
  });
}

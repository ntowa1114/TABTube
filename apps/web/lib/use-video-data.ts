import {
  normalize,
  type CreateVideoInput,
  type Instrument,
  type UpdateVideoInput,
} from '@tabtube/shared';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { InferResponseType } from 'hono/client';
import { useAuth } from '@/components/auth/AuthProvider';
import { api, unwrap } from './api/client';
import { ApiRequestError } from './api/errors';
import { withoutVideo, withVideo, type Library } from './library';
import { meKeys } from './use-me';

export type VideoDetail = InferResponseType<(typeof api.videos)[':youtubeId']['$get'], 200>;
export type YouTubeLookup = InferResponseType<
  (typeof api.youtube.videos)[':youtubeId']['$get'],
  200
>;
type Quota = InferResponseType<typeof api.youtube.quota.$get, 200>;

const keys = {
  detail: (youtubeId: string) => ['video', youtubeId],
  lookup: (youtubeId: string) => ['youtube', 'lookup', youtubeId],
  search: (q: string, tab: boolean) => ['youtube', 'search', normalize(q), tab],
  quota: ['youtube', 'quota'],
};

/** 登録者かどうかなど、カタログにない情報を含む1本分（要ログイン） */
export function useVideoDetail(youtubeId: string, enabled = true) {
  return useQuery({
    queryKey: keys.detail(youtubeId),
    queryFn: () => unwrap(api.videos[':youtubeId'].$get({ param: { youtubeId } })),
    enabled,
    staleTime: 5 * 60_000,
  });
}

/** 登録する前の下調べ。登録できるか、登録済みか、曲名などの初期値（要ログイン） */
export function useYouTubeLookup(youtubeId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: keys.lookup(youtubeId ?? ''),
    queryFn: () =>
      unwrap(api.youtube.videos[':youtubeId'].$get({ param: { youtubeId: youtubeId! } })),
    enabled: enabled && youtubeId !== undefined,
    staleTime: 5 * 60_000,
  });
}

export function useYouTubeQuota() {
  const { status } = useAuth();
  return useQuery({
    queryKey: keys.quota,
    queryFn: () => unwrap(api.youtube.quota.$get()),
    enabled: status === 'signedIn',
  });
}

/** 回数に限りがあるので、refetch を呼んだときだけ検索する。同じ語の結果は、戻ってきたときも出す */
export function useYouTubeSearch(q: string, tab: boolean) {
  const client = useQueryClient();
  return useQuery({
    queryKey: keys.search(q, tab),
    queryFn: async () => {
      try {
        const query = { q: q.slice(0, 100), tab: tab ? ('1' as const) : ('0' as const) };
        const { items, quota } = await unwrap(api.youtube.search.$get({ query }));
        client.setQueryData<Quota>(keys.quota, quota);
        return items;
      } catch (err) {
        if (err instanceof ApiRequestError && err.code === 'limit_reached') {
          client.setQueryData<Quota>(keys.quota, (old) => ({
            limit: old?.limit ?? 0,
            remaining: 0,
          }));
        }
        throw err;
      }
    },
    enabled: false,
    retry: false,
    gcTime: 60 * 60_000,
  });
}

/** カタログに載るまで（1分ほど）待たず、手元のライブラリへすぐに反映する */
function applyVideo(
  client: QueryClient,
  video: VideoDetail,
  artist?: { kana?: string; aliases?: string[] },
) {
  const { youtubeId } = video;
  client.setQueryData<Library>(['library'], (l) => l && withVideo(l, video, artist));
  client.setQueryData(keys.detail(youtubeId), video);
  void client.invalidateQueries({ queryKey: meKeys.uploads });
  client.setQueryData<YouTubeLookup>(
    keys.lookup(youtubeId),
    (l) => l && { ...l, registrable: false, registered: video },
  );
}

/** 既存のアーティストを選んだときは id だけなので、読みや別名はない */
const artistExtra = (ref: CreateVideoInput['artist'] | undefined) =>
  ref && 'name' in ref ? ref : undefined;

export function useVideoMutations(youtubeId: string) {
  const client = useQueryClient();
  const param = { youtubeId };
  const create = useMutation({
    mutationFn: (input: Omit<CreateVideoInput, 'youtubeId'>) =>
      unwrap(api.videos.$post({ json: { youtubeId, ...input } })),
    onSuccess: (video, input) => applyVideo(client, video, artistExtra(input.artist)),
    // ほかの人が先に登録していたら、登録済みの表示に変える
    onError: () => void client.invalidateQueries({ queryKey: keys.lookup(youtubeId) }),
  });
  const update = useMutation({
    mutationFn: (json: UpdateVideoInput) =>
      unwrap(api.videos[':youtubeId'].$patch({ param, json })),
    onSuccess: (video, input) => applyVideo(client, video, artistExtra(input.artist)),
  });
  const addInstruments = useMutation({
    mutationFn: (instruments: Instrument[]) =>
      unwrap(api.videos[':youtubeId'].instruments.$post({ param, json: { instruments } })),
    onSuccess: (video) => applyVideo(client, video),
  });
  /** 管理者だけ */
  const hide = useMutation({
    mutationFn: () =>
      unwrap(api.admin.videos[':youtubeId'].$patch({ param, json: { status: 'hidden' } })),
    onSuccess: (video) => applyVideo(client, video),
  });
  const remove = useMutation({
    mutationFn: () => unwrap(api.admin.videos[':youtubeId'].$delete({ param })),
    onSuccess: () => {
      client.setQueryData<Library>(['library'], (l) => l && withoutVideo(l, youtubeId));
      void client.invalidateQueries({ queryKey: meKeys.uploads });
      void client.resetQueries({ queryKey: keys.detail(youtubeId) });
      client.removeQueries({ queryKey: keys.lookup(youtubeId) });
    },
  });
  return { create, update, addInstruments, hide, remove };
}

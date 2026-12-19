import type { AppType } from '@tabtube/api';
import { apiErrorSchema } from '@tabtube/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { hc, type ClientResponse, type InferResponseType } from 'hono/client';
import { getToken } from './auth';

async function authorizedFetch(input: RequestInfo | URL, init?: RequestInit) {
  const send = async (refresh: boolean) => {
    const headers = new Headers(init?.headers);
    const token = await getToken(refresh);
    if (token) headers.set('authorization', `Bearer ${token}`);
    return fetch(input, { ...init, headers });
  };
  const res = await send(false);
  return res.status === 401 ? send(true) : res;
}

const { admin } = hc<AppType>('/', { fetch: authorizedFetch }).api.v1;
export { admin };

async function unwrap<T>(request: Promise<ClientResponse<T, number, string>>): Promise<T> {
  const res = await request;
  const text = await res.text();
  if (res.ok) return (text ? JSON.parse(text) : undefined) as T;
  throw new Error(messageOf(text) ?? `失敗しました（${res.status}）`);
}

function messageOf(text: string): string | undefined {
  try {
    return apiErrorSchema.parse(JSON.parse(text)).error.message;
  } catch {
    return undefined;
  }
}

export type Report = InferResponseType<typeof admin.reports.$get, 200>['items'][number];
export type Artist = InferResponseType<typeof admin.artists.$get, 200>['items'][number];
export type AdminVideo = InferResponseType<typeof admin.videos.$get, 200>['items'][number];
export type VideoStatus = AdminVideo['status'];

export const useReports = () =>
  useQuery({
    queryKey: ['reports'],
    queryFn: async () => (await unwrap(admin.reports.$get())).items,
  });

export const useArtists = () =>
  useQuery({
    queryKey: ['artists'],
    queryFn: async () => (await unwrap(admin.artists.$get())).items,
  });

export const useVideos = (q: string, status: VideoStatus | '') =>
  useQuery({
    queryKey: ['videos', q, status],
    queryFn: () =>
      unwrap(admin.videos.$get({ query: { ...(q && { q }), ...(status && { status }) } })),
    placeholderData: (prev) => prev,
  });

type VideoPatch = Parameters<(typeof admin.videos)[':youtubeId']['$patch']>[0]['json'];
type ArtistPatch = Parameters<(typeof admin.artists)[':artistId']['$patch']>[0]['json'];

/** 変えたあとは全部読み直す（通報・動画・アーティストは互いに影響する） */
function useChange<T>(run: (input: T) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: run, onSettled: () => client.invalidateQueries() });
}

export const closeReport = (youtubeId: string) =>
  unwrap(admin.reports[':youtubeId'].close.$post({ param: { youtubeId } }));
export const patchVideo = (youtubeId: string, json: VideoPatch) =>
  unwrap(admin.videos[':youtubeId'].$patch({ param: { youtubeId }, json }));

export const useCloseReport = () => useChange(closeReport);
export const usePatchVideo = () =>
  useChange(({ youtubeId, ...json }: VideoPatch & { youtubeId: string }) =>
    patchVideo(youtubeId, json),
  );
export const useDeleteVideo = () =>
  useChange((youtubeId: string) =>
    unwrap(admin.videos[':youtubeId'].$delete({ param: { youtubeId } })),
  );
export const usePatchArtist = () =>
  useChange(({ artistId, ...json }: ArtistPatch & { artistId: string }) =>
    unwrap(admin.artists[':artistId'].$patch({ param: { artistId }, json })),
  );
export const useMergeArtists = () =>
  useChange((json: { fromId: string; intoId: string }) =>
    unwrap(admin.artists.merge.$post({ json })),
  );

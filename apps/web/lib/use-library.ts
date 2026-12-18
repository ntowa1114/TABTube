import { catalogManifestSchema, catalogSchema } from '@tabtube/shared';
import { useQuery } from '@tanstack/react-query';
import { ApiRequestError, toApiError } from './api/errors';
import { copy } from './copy';
import { buildLibrary, type Library } from './library';

async function fetchJson(url: string, signal: AbortSignal): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, { signal });
  } catch (err) {
    if (signal.aborted) throw err;
    throw new ApiRequestError('network', copy.errors.network);
  }
  if (!res.ok) throw await toApiError(res);
  return res.json();
}

async function fetchLibrary(signal: AbortSignal): Promise<Library> {
  const manifest = catalogManifestSchema.parse(await fetchJson('/catalog/manifest.json', signal));
  // 中身のハッシュがファイル名に入っているので、変わっていなければブラウザのキャッシュから読む
  return buildLibrary(catalogSchema.parse(await fetchJson(manifest.url, signal)));
}

/** ライブラリ全体。1回読み込めば、検索も並べ替えも端末の中で終わる */
export function useLibrary() {
  return useQuery({
    queryKey: ['library'],
    queryFn: ({ signal }) => fetchLibrary(signal),
    staleTime: 5 * 60_000,
    gcTime: Infinity,
    structuralSharing: false,
  });
}

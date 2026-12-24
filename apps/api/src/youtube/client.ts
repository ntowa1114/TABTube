import { thumbnailUrl } from '@tabtube/shared';
/** YouTube Data API v3 の必要な部分だけ。テストでは差し替える */
export interface YouTubeVideo {
  id: string;
  title: string;
  channelTitle: string;
  durationSec: number | null;
  embeddable: boolean;
  /** 「子ども向け」の動画 */
  madeForKids: boolean;
  privacyStatus: 'public' | 'unlisted' | 'private' | string;
  liveBroadcastContent: 'none' | 'live' | 'upcoming' | string;
}

export interface YouTubeSearchItem {
  youtubeId: string;
  title: string;
  channelTitle: string;
  thumbnailUrl: string;
  publishedAt: string;
}

export interface YouTubeChannel {
  id: string;
  title: string;
  /** アップロードした動画の再生リスト（UU…） */
  uploadsPlaylistId: string;
}

export interface YouTubePlaylistItem {
  youtubeId: string;
  title: string;
  /** 再生リストに入った日時（アップロード一覧では公開日時） */
  publishedAt: string;
}

export interface YouTubeClient {
  /** 最大50件。見つからない（削除・非公開）動画は結果に含まれない */
  getVideos(ids: string[]): Promise<Map<string, YouTubeVideo>>;
  /** search.list（100ユニット）。埋め込みできる動画だけ、YouTube が返した順 */
  search(query: string): Promise<YouTubeSearchItem[]>;
  /** channels.list（1ユニット）。ハンドル（@なし）かチャンネルID で引く。なければ null */
  getChannel(ref: { handle: string } | { id: string }): Promise<YouTubeChannel | null>;
  /** playlistItems.list（1ユニット、50件まで）。アップロード一覧は新しい順に返る */
  listPlaylistItems(
    playlistId: string,
    pageToken?: string,
  ): Promise<{ items: YouTubePlaylistItem[]; nextPageToken: string | null }>;
}

/** YouTube の検索 API が返すタイトルは HTML エスケープされている */
export function decodeHtmlEntities(text: string): string {
  const named: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] === '#') {
      const n =
        code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
      return Number.isFinite(n) ? String.fromCodePoint(n) : whole;
    }
    return named[code.toLowerCase()] ?? whole;
  });
}

/** YouTube の上限（ユニット）を使い切ったときなど、再試行しても今日は直らないエラー */
export class YouTubeApiError extends Error {
  constructor(
    readonly status: number,
    readonly reason: string | undefined,
    message: string,
  ) {
    super(message);
    this.name = 'YouTubeApiError';
  }
}

export type UnavailableReason =
  'not_found' | 'private' | 'not_embeddable' | 'live' | 'made_for_kids';

export const UNAVAILABLE_MESSAGES: Record<UnavailableReason, string> = {
  not_embeddable: 'この動画は埋め込みが許可されていないため登録できません',
  private: 'この動画は非公開のため登録できません',
  not_found: 'この動画は削除されています',
  live: 'ライブ配信中の動画は登録できません',
  made_for_kids: '子ども向けに設定されている動画は登録できません',
};

/** 登録できない理由。登録できるなら null */
export function unavailableReason(video: YouTubeVideo | undefined): UnavailableReason | null {
  if (!video) return 'not_found';
  if (video.privacyStatus === 'private') return 'private';
  if (!video.embeddable) return 'not_embeddable';
  if (video.liveBroadcastContent === 'live' || video.liveBroadcastContent === 'upcoming') {
    return 'live';
  }
  // 再生履歴などを記録しないことが YouTube の規約で求められるので、はじめから扱わない（90 の A-14）
  if (video.madeForKids) return 'made_for_kids';
  return null;
}

/** ISO 8601 の期間（PT1H2M3S）を秒に。解釈できなければ null */
export function parseIsoDuration(value: string | undefined): number | null {
  const m = value?.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m) return null;
  const [, d, h, min, s] = m.map((v) => Number(v ?? 0)) as [number, number, number, number, number];
  return d * 86400 + h * 3600 + min * 60 + s;
}

interface ApiErrorBody {
  error?: { message?: string; errors?: { reason?: string }[] };
}

interface SearchListResponse extends ApiErrorBody {
  items?: {
    id?: { videoId?: string };
    snippet?: {
      title?: string;
      channelTitle?: string;
      publishedAt?: string;
      thumbnails?: Record<string, { url?: string } | undefined>;
    };
  }[];
}

interface ChannelsListResponse extends ApiErrorBody {
  items?: {
    id: string;
    snippet?: { title?: string };
    contentDetails?: { relatedPlaylists?: { uploads?: string } };
  }[];
}

interface PlaylistItemsListResponse extends ApiErrorBody {
  nextPageToken?: string;
  items?: {
    snippet?: { title?: string; publishedAt?: string; resourceId?: { videoId?: string } };
  }[];
}

interface VideosListResponse {
  items?: {
    id: string;
    snippet?: { title?: string; channelTitle?: string; liveBroadcastContent?: string };
    contentDetails?: { duration?: string };
    status?: { embeddable?: boolean; privacyStatus?: string; madeForKids?: boolean };
  }[];
  error?: { message?: string };
}

/** API キーは呼ばれたときに1回だけ取得してメモリに置く */
export function createYouTubeClient(getApiKey: () => Promise<string>): YouTubeClient {
  let keyPromise: Promise<string> | undefined;
  return {
    async getVideos(ids) {
      const result = new Map<string, YouTubeVideo>();
      if (ids.length === 0) return result;
      if (ids.length > 50) throw new Error('videos.list は50件まで');
      keyPromise ??= getApiKey();
      const params = new URLSearchParams({
        part: 'snippet,contentDetails,status',
        id: ids.join(','),
        maxResults: '50',
        key: await keyPromise,
      });
      const res = await fetch(`https://www.googleapis.com/youtube/v3/videos?${params}`);
      const body = (await res.json()) as VideosListResponse & ApiErrorBody;
      if (!res.ok) throw toApiError(res.status, body);
      for (const item of body.items ?? []) {
        result.set(item.id, {
          id: item.id,
          title: item.snippet?.title ?? '',
          channelTitle: item.snippet?.channelTitle ?? '',
          durationSec: parseIsoDuration(item.contentDetails?.duration),
          embeddable: item.status?.embeddable ?? false,
          madeForKids: item.status?.madeForKids ?? false,
          privacyStatus: item.status?.privacyStatus ?? 'private',
          liveBroadcastContent: item.snippet?.liveBroadcastContent ?? 'none',
        });
      }
      return result;
    },
    async search(query) {
      keyPromise ??= getApiKey();
      const params = new URLSearchParams({
        part: 'snippet',
        q: query,
        type: 'video',
        videoEmbeddable: 'true',
        maxResults: '20',
        regionCode: 'JP',
        relevanceLanguage: 'ja',
        key: await keyPromise,
      });
      const res = await fetch(`https://www.googleapis.com/youtube/v3/search?${params}`);
      const body = (await res.json()) as SearchListResponse;
      if (!res.ok) throw toApiError(res.status, body);
      return (body.items ?? []).flatMap((item) => {
        const youtubeId = item.id?.videoId;
        if (!youtubeId) return [];
        const thumbs = item.snippet?.thumbnails ?? {};
        return [
          {
            youtubeId,
            title: decodeHtmlEntities(item.snippet?.title ?? ''),
            channelTitle: decodeHtmlEntities(item.snippet?.channelTitle ?? ''),
            thumbnailUrl:
              thumbs.medium?.url ??
              thumbs.high?.url ??
              thumbs.default?.url ??
              thumbnailUrl(youtubeId),
            publishedAt: item.snippet?.publishedAt ?? '',
          },
        ];
      });
    },
    async getChannel(ref) {
      keyPromise ??= getApiKey();
      const params = new URLSearchParams({
        part: 'snippet,contentDetails',
        ...('handle' in ref ? { forHandle: ref.handle } : { id: ref.id }),
        key: await keyPromise,
      });
      const res = await fetch(`https://www.googleapis.com/youtube/v3/channels?${params}`);
      const body = (await res.json()) as ChannelsListResponse;
      if (!res.ok) throw toApiError(res.status, body);
      const item = body.items?.[0];
      const uploads = item?.contentDetails?.relatedPlaylists?.uploads;
      if (!item || !uploads) return null;
      return { id: item.id, title: item.snippet?.title ?? '', uploadsPlaylistId: uploads };
    },
    async listPlaylistItems(playlistId, pageToken) {
      keyPromise ??= getApiKey();
      const params = new URLSearchParams({
        part: 'snippet',
        playlistId,
        maxResults: '50',
        ...(pageToken && { pageToken }),
        key: await keyPromise,
      });
      const res = await fetch(`https://www.googleapis.com/youtube/v3/playlistItems?${params}`);
      const body = (await res.json()) as PlaylistItemsListResponse;
      if (!res.ok) throw toApiError(res.status, body);
      const items = (body.items ?? []).flatMap((item) => {
        const youtubeId = item.snippet?.resourceId?.videoId;
        if (!youtubeId) return [];
        return [
          {
            youtubeId,
            title: item.snippet?.title ?? '',
            publishedAt: item.snippet?.publishedAt ?? '',
          },
        ];
      });
      return { items, nextPageToken: body.nextPageToken ?? null };
    },
  };
}

function toApiError(status: number, body: ApiErrorBody) {
  return new YouTubeApiError(
    status,
    body.error?.errors?.[0]?.reason,
    `YouTube API: ${status} ${body.error?.message ?? ''}`,
  );
}

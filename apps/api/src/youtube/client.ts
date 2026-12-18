/** YouTube Data API v3 の必要な部分だけ。テストでは差し替える */
export interface YouTubeVideo {
  id: string;
  title: string;
  channelTitle: string;
  durationSec: number | null;
  embeddable: boolean;
  privacyStatus: 'public' | 'unlisted' | 'private' | string;
  liveBroadcastContent: 'none' | 'live' | 'upcoming' | string;
}

export interface YouTubeClient {
  /** 最大50件。見つからない（削除・非公開）動画は結果に含まれない */
  getVideos(ids: string[]): Promise<Map<string, YouTubeVideo>>;
}

export type UnavailableReason = 'not_found' | 'private' | 'not_embeddable' | 'live';

export const UNAVAILABLE_MESSAGES: Record<UnavailableReason, string> = {
  not_embeddable: 'この動画は埋め込みが許可されていないため登録できません',
  private: 'この動画は非公開のため登録できません',
  not_found: 'この動画は削除されています',
  live: 'ライブ配信中の動画は登録できません',
};

/** 登録できない理由。登録できるなら null */
export function unavailableReason(video: YouTubeVideo | undefined): UnavailableReason | null {
  if (!video) return 'not_found';
  if (video.privacyStatus === 'private') return 'private';
  if (!video.embeddable) return 'not_embeddable';
  if (video.liveBroadcastContent === 'live' || video.liveBroadcastContent === 'upcoming') {
    return 'live';
  }
  return null;
}

/** ISO 8601 の期間（PT1H2M3S）を秒に。解釈できなければ null */
export function parseIsoDuration(value: string | undefined): number | null {
  const m = value?.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m) return null;
  const [, d, h, min, s] = m.map((v) => Number(v ?? 0)) as [number, number, number, number, number];
  return d * 86400 + h * 3600 + min * 60 + s;
}

interface VideosListResponse {
  items?: {
    id: string;
    snippet?: { title?: string; channelTitle?: string; liveBroadcastContent?: string };
    contentDetails?: { duration?: string };
    status?: { embeddable?: boolean; privacyStatus?: string };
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
      const body = (await res.json()) as VideosListResponse;
      if (!res.ok) throw new Error(`YouTube API: ${res.status} ${body.error?.message ?? ''}`);
      for (const item of body.items ?? []) {
        result.set(item.id, {
          id: item.id,
          title: item.snippet?.title ?? '',
          channelTitle: item.snippet?.channelTitle ?? '',
          durationSec: parseIsoDuration(item.contentDetails?.duration),
          embeddable: item.status?.embeddable ?? false,
          privacyStatus: item.status?.privacyStatus ?? 'private',
          liveBroadcastContent: item.snippet?.liveBroadcastContent ?? 'none',
        });
      }
      return result;
    },
  };
}

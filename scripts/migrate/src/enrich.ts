import {
  unavailableReason,
  type YouTubeClient,
  type YouTubeVideo,
} from '@tabtube/api/src/youtube/client';

export interface YouTubeInfo {
  ytTitle: string;
  ytChannel: string;
  ytDurationSec?: number;
  /** 見られない理由。見られるなら null */
  unavailable: string | null;
}

/** 4. videos.list で全動画を取り直す（50件ずつ、1回1ユニット） */
export async function fetchYouTubeInfo(
  youtube: YouTubeClient,
  ids: string[],
  onProgress?: (done: number) => void,
): Promise<Map<string, YouTubeInfo>> {
  const result = new Map<string, YouTubeInfo>();
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    const found = await youtube.getVideos(chunk);
    for (const id of chunk) {
      const v: YouTubeVideo | undefined = found.get(id);
      result.set(id, {
        ytTitle: v?.title ?? '',
        ytChannel: v?.channelTitle ?? '',
        ytDurationSec: v?.durationSec ?? undefined,
        unavailable: unavailableReason(v),
      });
    }
    onProgress?.(Math.min(i + 50, ids.length));
  }
  return result;
}

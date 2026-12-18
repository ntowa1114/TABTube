import { createDb } from '../db/client';
import { createApiKeyLoader } from '../runtime';
import { createYouTubeClient } from '../youtube/client';
import { refreshVideos } from './refresh';

const db = createDb(process.env.TABLE_NAME!);
const youtube = createYouTubeClient(
  createApiKeyLoader({ youtubeApiKeyParam: process.env.YOUTUBE_API_KEY_PARAM }),
);

/** EventBridge Scheduler から毎日 4:00（日本時間）に呼ばれる。手動実行では {"maxVideos": n} で件数を絞れる */
export async function handler(event?: { maxVideos?: number }) {
  const result = await refreshVideos(db, youtube, new Date(), {
    maxVideos: typeof event?.maxVideos === 'number' ? event.maxVideos : undefined,
  });
  console.log(JSON.stringify({ msg: 'refresh', ...result }));
  return result;
}

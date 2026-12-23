import { createDb } from '../db/client';
import { defaultClock } from '../deps';
import { createApiKeyLoader } from '../runtime';
import { createYouTubeClient } from '../youtube/client';
import { runIngest } from './ingest';

const deps = {
  db: createDb(process.env.TABLE_NAME!),
  youtube: createYouTubeClient(
    createApiKeyLoader({ youtubeApiKeyParam: process.env.YOUTUBE_API_KEY_PARAM }),
  ),
  ...defaultClock,
};

/** 状態の保存と残りの数えに使う時間（ミリ秒） */
const MARGIN_MS = 60_000;

/**
 * EventBridge Scheduler から毎日1回呼ばれる（1回 INGEST_DAILY_LIMIT 本まで）。
 * リリース前にまとめて入れるときは、手動で {"limit": 2000} のように渡す
 */
export async function handler(
  event?: { limit?: number },
  context?: { getRemainingTimeInMillis(): number },
) {
  const limit =
    typeof event?.limit === 'number' ? event.limit : Number(process.env.INGEST_DAILY_LIMIT ?? 30);
  const result = await runIngest(deps, {
    limit,
    writeUnitsPerSecond: Number(process.env.INGEST_WRITE_UNITS ?? 40),
    deadline: context ? Date.now() + context.getRemainingTimeInMillis() - MARGIN_MS : undefined,
  });
  console.log(JSON.stringify({ msg: 'ingest', limit, ...result }));
  return result;
}

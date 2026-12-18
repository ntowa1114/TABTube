import { ScanCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import type { Db } from '../db/client';
import { keys } from '../db/keys';
import type { VideoItem } from '../services/library';
import { unavailableReason, type YouTubeClient } from '../youtube/client';

/** これより古い情報を取り直す（YouTube API の規約：保存したデータは30日以内に更新する） */
export const REFRESH_AFTER_DAYS = 25;
const BATCH = 50;

export interface RefreshResult {
  checked: number;
  updated: number;
  becameUnavailable: string[];
  becameActive: string[];
  /** videos.list は1回1ユニット */
  unitsUsed: number;
}

type Candidate = Pick<
  VideoItem,
  'youtubeId' | 'status' | 'ytTitle' | 'ytChannel' | 'ytDurationSec' | 'ytFetchedAt'
>;

async function findStale(db: Db, before: string): Promise<Candidate[]> {
  const items: Candidate[] = [];
  let startKey: Record<string, unknown> | undefined;
  do {
    const res = await db.doc.send(
      new ScanCommand({
        TableName: db.table,
        FilterExpression:
          'begins_with(PK, :video) AND SK = :meta AND (attribute_not_exists(ytFetchedAt) OR ytFetchedAt < :before)',
        ProjectionExpression: 'youtubeId, #status, ytTitle, ytChannel, ytDurationSec, ytFetchedAt',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: { ':video': 'VIDEO#', ':meta': 'META', ':before': before },
        ExclusiveStartKey: startKey,
      }),
    );
    items.push(...((res.Items ?? []) as Candidate[]));
    startKey = res.LastEvaluatedKey;
  } while (startKey);
  // 古いものから
  return items.sort((a, b) => (a.ytFetchedAt ?? '').localeCompare(b.ytFetchedAt ?? ''));
}

/**
 * 情報が古い動画を50件ずつ videos.list で取り直す（11-backend-spec §7）。
 * 見られなくなった動画は unavailable に、また見られるようになったら active に戻す。hidden（管理者が隠した）はそのまま
 */
export async function refreshVideos(
  db: Db,
  youtube: YouTubeClient,
  now: Date = new Date(),
  options: { maxVideos?: number } = {},
): Promise<RefreshResult> {
  const before = new Date(now.getTime() - REFRESH_AFTER_DAYS * 86400_000).toISOString();
  const stale = (await findStale(db, before)).slice(0, options.maxVideos ?? Infinity);
  const result: RefreshResult = {
    checked: stale.length,
    updated: 0,
    becameUnavailable: [],
    becameActive: [],
    unitsUsed: 0,
  };
  const fetchedAt = now.toISOString();

  for (let i = 0; i < stale.length; i += BATCH) {
    const chunk = stale.slice(i, i + BATCH);
    const found = await youtube.getVideos(chunk.map((v) => v.youtubeId));
    result.unitsUsed++;

    for (const video of chunk) {
      const yt = found.get(video.youtubeId);
      const viewable = unavailableReason(yt) === null;
      let status = video.status;
      if (video.status === 'active' && !viewable) status = 'unavailable';
      if (video.status === 'unavailable' && viewable) status = 'active';

      const values: Record<string, unknown> = {
        ':fetchedAt': fetchedAt,
        ':status': status,
        ':prevStatus': video.status,
      };
      const sets = ['ytFetchedAt = :fetchedAt', '#status = :status'];
      // 消えた動画は、前に取った情報を残す
      if (yt) {
        values[':title'] = yt.title;
        values[':channel'] = yt.channelTitle;
        sets.push('ytTitle = :title', 'ytChannel = :channel');
        if (yt.durationSec !== null) {
          values[':duration'] = yt.durationSec;
          sets.push('ytDurationSec = :duration');
        }
      }
      try {
        await db.doc.send(
          new UpdateCommand({
            TableName: db.table,
            Key: keys.video(video.youtubeId),
            UpdateExpression: `SET ${sets.join(', ')}`,
            // 読んでから書くまでに管理者が状態を変えていたら、そちらを優先する
            ConditionExpression: 'attribute_exists(PK) AND #status = :prevStatus',
            ExpressionAttributeNames: { '#status': 'status' },
            ExpressionAttributeValues: values,
          }),
        );
      } catch (err) {
        if ((err as Error).name === 'ConditionalCheckFailedException') continue;
        throw err;
      }
      result.updated++;
      if (status !== video.status) {
        (status === 'unavailable' ? result.becameUnavailable : result.becameActive).push(
          video.youtubeId,
        );
      }
    }
  }
  return result;
}

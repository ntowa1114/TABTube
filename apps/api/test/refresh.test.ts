import { GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { afterAll, describe, expect, it } from 'vitest';
import { refreshVideos } from '../src/jobs/refresh';
import { FakeYouTube, videoId } from './helpers/app';
import { setupTestDb } from './helpers/db';

const testDb = await setupTestDb();
afterAll(() => testDb?.teardown());

const NOW = new Date('2026-12-18T19:00:00Z');
const OLD = '2026-11-01T00:00:00.000Z'; // 25日より前
const FRESH = '2026-12-10T00:00:00.000Z';

describe.skipIf(!testDb)('YouTube 再取得ジョブ（DynamoDB）', () => {
  const db = testDb!.db;
  const put = (id: string, status: string, ytFetchedAt: string) =>
    db.doc.send(
      new PutCommand({
        TableName: db.table,
        Item: {
          PK: `VIDEO#${id}`,
          SK: 'META',
          youtubeId: id,
          songTitle: '曲',
          songTitleNorm: '曲',
          artistId: '01AAAAAAAAAAAAAAAAAAAAAAAA',
          instruments: ['guitar'],
          status,
          ytTitle: '古いタイトル',
          ytChannel: '古いチャンネル',
          ytDurationSec: 100,
          ytFetchedAt,
          createdBy: 'migration',
          createdAt: OLD,
          updatedAt: OLD,
        },
      }),
    );
  const get = async (id: string) =>
    (
      await db.doc.send(
        new GetCommand({ TableName: db.table, Key: { PK: `VIDEO#${id}`, SK: 'META' } }),
      )
    ).Item!;

  it('古い動画だけを取り直し、見られなくなったら unavailable、戻ったら active。hidden はそのまま', async () => {
    const youtube = new FakeYouTube();
    const ok = videoId(1201);
    const removed = videoId(1202);
    const notEmbeddable = videoId(1203);
    const back = videoId(1204);
    const hidden = videoId(1205);
    const fresh = videoId(1206);
    await Promise.all([
      put(ok, 'active', OLD),
      put(removed, 'active', OLD),
      put(notEmbeddable, 'active', OLD),
      put(back, 'unavailable', OLD),
      put(hidden, 'hidden', OLD),
      put(fresh, 'active', FRESH),
    ]);
    youtube.add(ok, {
      title: '新しいタイトル',
      channelTitle: '新しいチャンネル',
      durationSec: 200,
    });
    youtube.add(notEmbeddable, { embeddable: false });
    youtube.add(back);
    youtube.add(hidden);
    youtube.add(fresh);

    const result = await refreshVideos(db, youtube, NOW);
    expect(result).toMatchObject({ checked: 5, updated: 5, unitsUsed: 1 });
    expect(result.becameUnavailable.sort()).toEqual([removed, notEmbeddable].sort());
    expect(result.becameActive).toEqual([back]);

    expect(await get(ok)).toMatchObject({
      status: 'active',
      ytTitle: '新しいタイトル',
      ytChannel: '新しいチャンネル',
      ytDurationSec: 200,
      ytFetchedAt: NOW.toISOString(),
    });
    // 消えた動画は前の情報を残す
    expect(await get(removed)).toMatchObject({ status: 'unavailable', ytTitle: '古いタイトル' });
    expect(await get(back)).toMatchObject({ status: 'active' });
    expect(await get(hidden)).toMatchObject({ status: 'hidden', ytFetchedAt: NOW.toISOString() });
    expect(await get(fresh)).toMatchObject({ ytFetchedAt: FRESH, ytTitle: '古いタイトル' });

    // もう一度実行しても、取り直すものはない
    expect(await refreshVideos(db, youtube, NOW)).toMatchObject({ checked: 0, unitsUsed: 0 });
  });

  it('50件ずつ呼び、maxVideos で件数を絞れる', async () => {
    const youtube = new FakeYouTube();
    const ids = Array.from({ length: 60 }, (_, i) => videoId(1300 + i));
    for (const id of ids) {
      await put(id, 'active', OLD);
      youtube.add(id);
    }
    expect(await refreshVideos(db, youtube, NOW, { maxVideos: 5 })).toMatchObject({
      checked: 5,
      unitsUsed: 1,
    });
    const rest = await refreshVideos(db, youtube, NOW);
    expect(rest).toMatchObject({ checked: 55, updated: 55, unitsUsed: 2 });
  });
});

import { DeleteCommand, GetCommand, PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/client';
import { runIngest } from '../src/jobs/ingest';
import { listChannelItems } from '../src/services/channels';
import { createTestApp, videoId } from './helpers/app';
import { setupTestDb } from './helpers/db';

const testDb = await setupTestDb();
afterAll(() => testDb?.teardown());

const channelId = (n: number) => `UC${String(n).padStart(22, '0')}`;
const at = (day: number) =>
  `2026-${String(Math.ceil(day / 28)).padStart(2, '0')}-${String(((day - 1) % 28) + 1).padStart(2, '0')}T00:00:00Z`;

describe('権限（DB 不要）', () => {
  const { as } = createTestApp(null);
  it.each([
    ['get', '/admin/channels'],
    ['post', '/admin/channels'],
    ['patch', `/admin/channels/${channelId(1)}`],
    ['get', '/admin/ingest/review'],
    ['delete', `/admin/ingest/review/${videoId(1)}`],
  ] as const)('管理者以外は %s %s が 404', async (method, path) => {
    expect((await as('someone')[method](path, {})).status).toBe(404);
  });
});

describe.skipIf(!testDb)('チャンネルからの取り込み（DynamoDB）', () => {
  // DB がないときも、読み込みだけは通す（中身は skipIf で飛ばす）
  const db = (testDb?.db ?? null) as Db;
  const t = createTestApp(db);
  const admin = t.as('admin-sub', { admin: true });
  const ingest = (limit = 100) => runIngest(t.deps, { limit, writeUnitsPerSecond: Infinity });
  const video = async (id: string) =>
    (
      await db.doc.send(
        new GetCommand({ TableName: db.table, Key: { PK: `VIDEO#${id}`, SK: 'META' } }),
      )
    ).Item;
  const addChannel = async (n: number, body: Record<string, unknown> = {}) => {
    const id = channelId(n);
    t.youtube.addChannel(id, { handle: `ch${n}` });
    const res = await admin.post('/admin/channels', { channel: `@ch${n}`, ...body });
    expect(res.status).toBe(201);
    return id;
  };

  // テストごとに、前のテストのチャンネルを止め、状態を消す
  beforeEach(async () => {
    for (const c of await listChannelItems(t.deps)) {
      await admin.patch(`/admin/channels/${c.channelId}`, { enabled: false });
    }
    await db.doc.send(
      new DeleteCommand({ TableName: db.table, Key: { PK: 'INGEST#STATE', SK: 'META' } }),
    );
  });

  it('昔の動画から読み、同じチャンネルが続かないように登録する。2回目からは新しい分だけ読む', async () => {
    const a = await addChannel(1);
    const b = await addChannel(2);
    // A：TAB 3本＋TAB でない1本、B：1本
    const a1 = t.youtube.upload(a, videoId(3001), at(1));
    const a2 = t.youtube.upload(a, videoId(3002), at(2));
    t.youtube.upload(a, videoId(3003), at(3), { title: '雑談の動画' });
    const a3 = t.youtube.upload(a, videoId(3004), at(4));
    const b1 = t.youtube.upload(b, videoId(3101), at(5));

    const first = await ingest();
    expect(first).toMatchObject({
      channels: 2,
      discovered: 4,
      registered: 3,
      deferred: 1,
      remaining: 1,
    });
    // 新しい順に、A と B を交互に。A が2本続くところは次回へ
    const registered = [a3, b1, a2].map(video);
    const items = await Promise.all(registered);
    expect(items.map((v) => v?.createdBy)).toEqual(['ingest', 'ingest', 'ingest']);
    expect(items[0]!.createdAt < items[1]!.createdAt).toBe(true);
    expect(items[1]!.createdAt < items[2]!.createdAt).toBe(true);
    expect(await video(a1)).toBeUndefined();

    // B に新しい動画。どちらも1ページ目で読み終える
    const b2 = t.youtube.upload(b, videoId(3102), at(6));
    t.youtube.playlistCalls = 0;
    const second = await ingest();
    expect(t.youtube.playlistCalls).toBe(2);
    expect(second).toMatchObject({ discovered: 1, registered: 2, remaining: 0 });
    const [va1, vb2] = await Promise.all([video(a1), video(b2)]);
    // 前回の最後は A なので、B から
    expect(vb2!.createdAt < va1!.createdAt).toBe(true);

    const channels = await admin.get('/admin/channels');
    const list = (await channels.json()) as {
      items: { channelId: string; backfilled: boolean; queued: number }[];
    };
    expect(list.items.find((c) => c.channelId === a)).toMatchObject({
      backfilled: true,
      queued: 0,
    });
  });

  it('登録済みは入れず、見られない動画は捨て、解析できないものとショートは要確認に回す', async () => {
    const c = await addChannel(3);
    const d = await addChannel(4, { slashOrder: 'artist-song', defaultInstruments: ['bass'] });
    const known = t.youtube.upload(c, videoId(3201), at(1));
    await db.doc.send(
      new PutCommand({
        TableName: db.table,
        Item: { PK: `VIDEO#${known}`, SK: 'META', youtubeId: known, createdBy: 'someone' },
      }),
    );
    const notEmbeddable = t.youtube.upload(c, videoId(3202), at(2), { embeddable: false });
    const noParse = t.youtube.upload(c, videoId(3203), at(3), { title: '【TAB譜】題名だけ' });
    const short = t.youtube.upload(c, videoId(3204), at(4), { durationSec: 45 });
    const shortsTag = t.youtube.upload(c, videoId(3206), at(4), {
      title: '【TAB】曲 / アーティスト #shorts',
      durationSec: 120,
    });
    // 「A - B」もチャンネルの順番（既定は 曲名 - アーティスト）で読む
    const hyphen = t.youtube.upload(c, videoId(3205), at(4), {
      title: '【TAB譜】『夏の歌 - 新しいバンド』【Guitar】',
    });
    const reversed = t.youtube.upload(d, videoId(3301), at(5), {
      title: '【TAB】バンド名 / 曲の名前',
    });

    const result = await ingest();
    expect(result).toMatchObject({
      discovered: 6,
      registered: 2,
      dropped: 1,
      review: 3,
      remaining: 0,
    });
    expect((await video(known))?.createdBy).toBe('someone');
    expect(await video(notEmbeddable)).toBeUndefined();
    // チャンネルの設定どおり「アーティスト / 曲名」、楽器がなければチャンネルの楽器
    expect(await video(reversed)).toMatchObject({ songTitle: '曲の名前', instruments: ['bass'] });
    expect(await video(hyphen)).toMatchObject({ songTitle: '夏の歌', instruments: ['guitar'] });

    const review = (await (await admin.get('/admin/ingest/review')).json()) as {
      items: { youtubeId: string; reason: string }[];
    };
    expect(Object.fromEntries(review.items.map((r) => [r.youtubeId, r.reason]))).toEqual({
      [noParse]: 'parse_failed',
      [short]: 'short',
      [shortsTag]: 'short',
    });
    expect((await admin.delete(`/admin/ingest/review/${short}`)).status).toBe(204);
    const queue = await db.doc.send(
      new QueryCommand({
        TableName: db.table,
        KeyConditionExpression: 'PK = :pk',
        ExpressionAttributeValues: { ':pk': `INGESTQ#${c}` },
      }),
    );
    expect(queue.Count).toBe(0);
  });

  it('書き込みの速さを抑える（見つけた動画の書き込みも）', async () => {
    const f = await addChannel(6);
    for (let i = 0; i < 60; i++) t.youtube.upload(f, videoId(3500 + i), at(1 + (i % 28)));
    let now = 0;
    const slept: number[] = [];
    const result = await runIngest(t.deps, {
      limit: 0,
      writeUnitsPerSecond: 10,
      clock: () => now,
      sleep: async (ms) => {
        slept.push(ms);
        now += ms;
      },
    });
    expect(result).toMatchObject({ discovered: 60, registered: 0, remaining: 60 });
    // 25件・25件・10件に分け、毎秒10ユニットなので、2回目と3回目の前に2.5秒ずつ待つ
    expect(slept).toEqual([2500, 2500]);
    await admin.patch(`/admin/channels/${f}`, { enabled: false });
  });

  it('止めたチャンネルは読まず、同じチャンネルは2回登録できない', async () => {
    const e = await addChannel(5);
    t.youtube.upload(e, videoId(3401), at(1));
    expect((await admin.post('/admin/channels', { channel: `@ch5` })).status).toBe(409);
    expect((await admin.patch(`/admin/channels/${e}`, { enabled: false })).status).toBe(200);
    expect(await ingest()).toMatchObject({ channels: 0, discovered: 0, registered: 0 });
    expect((await admin.post('/admin/channels', { channel: '@nothing' })).status).toBe(404);
    expect((await admin.post('/admin/channels', { channel: 'ただの文字' })).status).toBe(400);
  });
});

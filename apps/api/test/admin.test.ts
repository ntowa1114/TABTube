import { GetCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Db } from '../src/db/client';
import { createTestApp, videoId } from './helpers/app';
import { setupTestDb } from './helpers/db';

const testDb = await setupTestDb();
afterAll(() => testDb?.teardown());

describe('権限（DB 不要）', () => {
  const { as } = createTestApp(null);
  it.each([
    ['get', '/admin/reports'],
    ['get', '/admin/artists'],
    ['get', '/admin/videos'],
    ['patch', `/admin/videos/${videoId(1)}`],
    ['delete', `/admin/videos/${videoId(1)}`],
    ['post', '/admin/artists/merge'],
  ] as const)('管理者以外は %s %s が 404', async (method, path) => {
    expect((await as('someone')[method](path, {})).status).toBe(404);
    expect((await as(null)[method](path, {})).status).toBe(404);
  });

  it('通報・アカウント削除はログインが必要', async () => {
    expect((await as(null).post(`/videos/${videoId(1)}/reports`, { reason: 'other' })).status).toBe(
      401,
    );
    expect((await as(null).delete('/me')).status).toBe(401);
  });
});

it('読み書きの容量を使い切ったら 503 で、待つよう伝える（DB 不要）', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const send = vi
    .fn()
    .mockRejectedValue(
      Object.assign(new Error('throttled'), { name: 'ProvisionedThroughputExceededException' }),
    );
  const { as } = createTestApp({ doc: { send }, table: 't' } as unknown as Db);
  const res = await as('busy-admin', { admin: true }).get('/admin/videos');
  expect(res.status).toBe(503);
  expect(await res.json()).toMatchObject({ error: { code: 'service_unavailable' } });
  expect(send).toHaveBeenCalledTimes(1);
  vi.restoreAllMocks();
});

interface ReportList {
  items: {
    youtubeId: string;
    count: number;
    reasons: Record<string, number>;
    reports: { reason: string; note: string }[];
    video: { songTitle: string } | null;
  }[];
}

describe.skipIf(!testDb)('通報と管理（DynamoDB）', () => {
  const { as, youtube, deps, notifications } = createTestApp(testDb?.db ?? null);
  const admin = as('adm-admin', { admin: true });
  const owner = as('adm-owner');
  const [v1, v2, v3] = [1001, 1002, 1003].map((n) => youtube.add(videoId(n)));
  const get = async (PK: string, SK: string) =>
    (await deps.db.doc.send(new GetCommand({ TableName: deps.db.table, Key: { PK, SK } }))).Item;

  beforeAll(async () => {
    for (const [id, artist] of [
      [v1, '通報アーティスト'],
      [v2, '統合元'],
      [v3, '統合先'],
    ] as const) {
      await owner.post('/videos', {
        youtubeId: id,
        songTitle: `曲${id}`,
        artist: { name: artist },
        instruments: ['guitar'],
      });
    }
  });

  it('通報すると管理者に通知が届き、未処理の一覧に出る。通報した人は出さない', async () => {
    const r1 = await as('adm-u1').post(`/videos/${v1}/reports`, {
      reason: 'wrong_info',
      note: '曲名が逆',
    });
    expect(r1.status).toBe(201);
    expect(notifications.at(-1)?.subject).toContain(`曲${v1}`);
    expect(notifications.at(-1)?.message).toContain('曲名・アーティストが違う');

    // 1人1回
    const mine = async (sub: string) =>
      (await (await as(sub).get(`/videos/${v1}/reports/mine`)).json()) as unknown;
    expect(await mine('adm-u1')).toEqual({ reported: true });
    expect(await mine('adm-u2')).toEqual({ reported: false });
    expect((await as('adm-u1').post(`/videos/${v1}/reports`, { reason: 'other' })).status).toBe(
      409,
    );
    await as('adm-u2').post(`/videos/${v1}/reports`, { reason: 'wrong_info' });
    await as('adm-u3').post(`/videos/${v1}/reports`, { reason: 'unavailable' });
    // 登録されていない動画は 404
    expect(
      (await as('adm-u1').post(`/videos/${videoId(1099)}/reports`, { reason: 'other' })).status,
    ).toBe(404);

    const list = (await (await admin.get('/admin/reports')).json()) as ReportList;
    const item = list.items.find((i) => i.youtubeId === v1)!;
    expect(item).toMatchObject({
      count: 3,
      reasons: { wrong_info: 2, unavailable: 1 },
      video: { songTitle: `曲${v1}` },
    });
    expect(item.reports).toHaveLength(3);
    expect(JSON.stringify(item)).not.toContain('adm-u1');
  });

  it('閉じると一覧から消え、新しい通報が来るとまた出る', async () => {
    expect((await admin.post(`/admin/reports/${v1}/close`)).status).toBe(204);
    let list = (await (await admin.get('/admin/reports')).json()) as ReportList;
    expect(list.items.some((i) => i.youtubeId === v1)).toBe(false);

    await as('adm-u4').post(`/videos/${v1}/reports`, { reason: 'inappropriate' });
    list = (await (await admin.get('/admin/reports')).json()) as ReportList;
    expect(list.items.find((i) => i.youtubeId === v1)?.count).toBe(4);

    expect((await admin.post(`/admin/reports/${videoId(1098)}/close`)).status).toBe(404);
  });

  it('管理者は非表示にでき、登録者は状態を変えられない', async () => {
    expect((await owner.patch(`/videos/${v1}`, { status: 'hidden' })).status).toBe(400);
    const res = await admin.patch(`/admin/videos/${v1}`, { status: 'hidden' });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: 'hidden' });

    const hidden = (await (await admin.get('/admin/videos?status=hidden')).json()) as {
      items: { youtubeId: string }[];
    };
    expect(hidden.items.map((i) => i.youtubeId)).toContain(v1);
    const byArtist = (await (
      await admin.get(`/admin/videos?q=${encodeURIComponent('通報あーてぃすと')}`)
    ).json()) as {
      items: { youtubeId: string; artist: { name: string } }[];
    };
    expect(byArtist.items).toMatchObject([{ youtubeId: v1, artist: { name: '通報アーティスト' } }]);
  });

  it('削除すると STATS と通報も消える', async () => {
    expect((await admin.delete(`/admin/videos/${v1}`)).status).toBe(204);
    expect(await get(`VIDEO#${v1}`, 'META')).toBeUndefined();
    expect(await get(`VIDEO#${v1}`, 'STATS')).toBeUndefined();
    const reports = await deps.db.doc.send(
      new QueryCommand({
        TableName: deps.db.table,
        KeyConditionExpression: 'PK = :pk',
        ExpressionAttributeValues: { ':pk': `REPORT#${v1}` },
      }),
    );
    expect(reports.Items).toEqual([]);
    expect((await admin.delete(`/admin/videos/${v1}`)).status).toBe(404);
  });

  it('アーティストの編集で名前の索引も付け替え、他人の名前は 409', async () => {
    const v2Body = (await (await owner.get(`/videos/${v2}`)).json()) as { artist: { id: string } };
    const v3Body = (await (await owner.get(`/videos/${v3}`)).json()) as { artist: { id: string } };
    const from = v2Body.artist.id;
    const into = v3Body.artist.id;

    const edited = await admin.patch(`/admin/artists/${from}`, {
      kana: 'とうごうもと',
      aliases: ['Merge From'],
    });
    expect(await edited.json()).toMatchObject({ kana: 'とうごうもと', aliases: ['Merge From'] });
    expect((await get('ARTISTNAME#mergefrom', 'META'))?.artistId).toBe(from);

    const artists = (await (await admin.get('/admin/artists')).json()) as {
      items: { id: string }[];
    };
    expect(artists.items.find((a) => a.id === from)).toEqual({
      id: from,
      name: '統合元',
      kana: 'とうごうもと',
      aliases: ['Merge From'],
      videoCount: 1,
    });

    // 統合先の名前を別名にはできない
    expect((await admin.patch(`/admin/artists/${from}`, { aliases: ['統合先'] })).status).toBe(409);
    expect((await get('ARTISTNAME#mergefrom', 'META'))?.artistId).toBe(from);

    // 統合：動画が付け替わり、名前の索引が統合先を指し、統合元は消える
    const merged = await admin.post('/admin/artists/merge', { fromId: from, intoId: into });
    expect(await merged.json()).toMatchObject({
      movedVideos: 1,
      aliases: ['統合元', 'Merge From'],
    });
    expect(
      ((await (await owner.get(`/videos/${v2}`)).json()) as { artist: { id: string } }).artist.id,
    ).toBe(into);
    expect((await get('ARTISTNAME#統合元', 'META'))?.artistId).toBe(into);
    expect((await get('ARTISTNAME#mergefrom', 'META'))?.artistId).toBe(into);
    expect(await get(`ARTIST#${from}`, 'META')).toBeUndefined();

    // 統合後、統合元の名前で登録すると統合先になる
    const v4 = youtube.add(videoId(1004));
    const created = await owner.post('/videos', {
      youtubeId: v4,
      songTitle: '曲',
      artist: { name: '統合元' },
      instruments: ['bass'],
    });
    expect(((await created.json()) as { artist: { id: string } }).artist.id).toBe(into);
  });
});

describe.skipIf(!testDb)('アカウント削除（DynamoDB）', () => {
  const { as, youtube, deps, deletedUsers } = createTestApp(testDb?.db ?? null);
  const leaver = as('del-leaver', { username: 'Google_123' });
  const other = as('del-other');
  const [v1, v2] = [1101, 1102].map((n) => youtube.add(videoId(n)));

  it('本人の項目・プレイリストが全部消え、登録した動画は残って登録者が deleted になる', async () => {
    await leaver.post('/videos', {
      youtubeId: v1,
      songTitle: '残る曲',
      artist: { name: '退会テスト' },
      instruments: ['guitar'],
    });
    await other.post('/videos', {
      youtubeId: v2,
      songTitle: '他人の曲',
      artist: { name: '退会テスト' },
      instruments: ['guitar'],
    });
    await leaver.put(`/me/favorites/${v2}`);
    await other.put(`/me/favorites/${v2}`);
    await leaver.put(`/me/history/${v1}`, { instrument: 'guitar', positionSec: 3 });
    await leaver.post('/me/loops', { youtubeId: v1, startSec: 1, endSec: 2 });
    await leaver.get(`/youtube/search?q=${encodeURIComponent(`退会 ${Date.now()}`)}`);
    const pl = (await (
      await leaver.post('/playlists', { name: '消える', visibility: 'link' })
    ).json()) as { id: string };
    await leaver.post(`/playlists/${pl.id}/items`, { youtubeId: v2, instrument: 'guitar' });
    // 他人のプレイリストに入っている自分の動画は残る
    const otherPl = (await (await other.post('/playlists', { name: '残る' })).json()) as {
      id: string;
    };
    await other.post(`/playlists/${otherPl.id}/items`, { youtubeId: v1, instrument: 'guitar' });

    expect((await leaver.delete('/me')).status).toBe(204);

    const query = async (pk: string) =>
      (
        await deps.db.doc.send(
          new QueryCommand({
            TableName: deps.db.table,
            KeyConditionExpression: 'PK = :pk',
            ExpressionAttributeValues: { ':pk': pk },
          }),
        )
      ).Items ?? [];
    expect(await query('USER#del-leaver')).toEqual([]);
    expect(await query(`PL#${pl.id}`)).toEqual([]);
    expect(await query(`PL#${otherPl.id}`)).toHaveLength(2);

    const video = (
      await deps.db.doc.send(
        new GetCommand({ TableName: deps.db.table, Key: { PK: `VIDEO#${v1}`, SK: 'META' } }),
      )
    ).Item!;
    expect(video.createdBy).toBe('deleted');
    expect(video.GSI1PK).toBeUndefined();

    const stats = (
      await deps.db.doc.send(
        new GetCommand({ TableName: deps.db.table, Key: { PK: `VIDEO#${v2}`, SK: 'STATS' } }),
      )
    ).Item!;
    expect(stats.favoriteCount).toBe(1);
    expect(deletedUsers).toEqual([{ sub: 'del-leaver', username: 'Google_123' }]);
    // 他人のデータは残る
    expect(await (await other.get('/me/favorites')).json()).toEqual({ youtubeIds: [v2] });
  });
});

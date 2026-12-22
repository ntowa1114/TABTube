import { GetCommand } from '@aws-sdk/lib-dynamodb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, videoId } from './helpers/app';
import { setupTestDb } from './helpers/db';

const testDb = await setupTestDb();
afterAll(() => testDb?.teardown());

describe('ログインしていないとき（DB 不要）', () => {
  const { as } = createTestApp(null);
  it.each([
    ['get', '/me/favorites'],
    ['put', `/me/favorites/${videoId(1)}`],
    ['get', '/me/history'],
    ['post', '/me/history/import'],
    ['get', `/me/loops?v=${videoId(1)}`],
    ['post', '/me/loops'],
    ['get', '/me/settings'],
    ['put', '/me/settings'],
  ] as const)('%s %s は 401', async (method, path) => {
    expect((await as(null)[method](path)).status).toBe(401);
  });
});

describe.skipIf(!testDb)('本人のデータ（DynamoDB）', () => {
  const { as, youtube, deps } = createTestApp(testDb?.db ?? null);
  const alice = as('alice');
  const bob = as('bob');
  const v1 = youtube.add(videoId(701));
  const v2 = youtube.add(videoId(702));

  const favoriteCount = async (id: string) =>
    (
      await deps.db.doc.send(
        new GetCommand({ TableName: deps.db.table, Key: { PK: `VIDEO#${id}`, SK: 'STATS' } }),
      )
    ).Item?.favoriteCount as number;

  beforeAll(async () => {
    for (const id of [v1, v2]) {
      await alice.post('/videos', {
        youtubeId: id,
        songTitle: `曲${id}`,
        artist: { name: 'テストアーティスト' },
        instruments: ['guitar'],
      });
    }
  });

  describe('設定', () => {
    it('保存するまでは空。置き換えると本人の分だけ返る', async () => {
      const empty = await alice.get('/me/settings');
      expect(await empty.json()).toEqual({ settings: {}, updatedAt: null });
      const settings = { 'tabtube.theme.v1': 'dark', 'tabtube.speeds.v1': '0.5,0.9,1' };
      const put = await alice.put('/me/settings', { settings });
      expect(put.status).toBe(200);
      const got = (await (await alice.get('/me/settings')).json()) as { settings: object };
      expect(got.settings).toEqual(settings);
      expect(await (await bob.get('/me/settings')).json()).toMatchObject({ settings: {} });
      await alice.put('/me/settings', { settings: { 'tabtube.theme.v1': 'light' } });
      expect(await (await alice.get('/me/settings')).json()).toMatchObject({
        settings: { 'tabtube.theme.v1': 'light' },
      });
    });

    it('キーの形や大きさが違えば 400', async () => {
      expect((await alice.put('/me/settings', { settings: { other: 'x' } })).status).toBe(400);
      const long = { 'tabtube.theme.v1': 'x'.repeat(501) };
      expect((await alice.put('/me/settings', { settings: long })).status).toBe(400);
      const many = Object.fromEntries(
        Array.from({ length: 41 }, (_, i) => [`tabtube.k${i}.v1`, '1']),
      );
      expect((await alice.put('/me/settings', { settings: many })).status).toBe(400);
    });
  });

  describe('お気に入り', () => {
    it('追加・削除は冪等で、お気に入り数も一緒に増減する', async () => {
      expect((await alice.put(`/me/favorites/${v1}`)).status).toBe(204);
      expect((await alice.put(`/me/favorites/${v1}`)).status).toBe(204);
      expect((await bob.put(`/me/favorites/${v1}`)).status).toBe(204);
      expect(await favoriteCount(v1)).toBe(2);

      expect((await alice.delete(`/me/favorites/${v1}`)).status).toBe(204);
      expect((await alice.delete(`/me/favorites/${v1}`)).status).toBe(204);
      expect(await favoriteCount(v1)).toBe(1);
    });

    it('一覧は本人の分だけ（新しい順）', async () => {
      await alice.put(`/me/favorites/${v1}`);
      await alice.put(`/me/favorites/${v2}`);
      expect(await (await alice.get('/me/favorites')).json()).toEqual({ youtubeIds: [v2, v1] });
      expect(await (await bob.get('/me/favorites')).json()).toEqual({ youtubeIds: [v1] });
    });

    it('登録されていない動画は 404', async () => {
      expect((await alice.put(`/me/favorites/${videoId(799)}`)).status).toBe(404);
    });
  });

  describe('再生履歴', () => {
    it('同じ動画は上書きし、新しい順で返す。他人の履歴は見えない', async () => {
      await alice.put(`/me/history/${v1}`, { instrument: 'guitar', positionSec: 10 });
      await alice.put(`/me/history/${v2}`, { instrument: 'bass', positionSec: 20 });
      await alice.put(`/me/history/${v1}`, { instrument: 'guitar', positionSec: 83.4 });
      const body = (await (await alice.get('/me/history')).json()) as {
        items: { youtubeId: string; positionSec: number }[];
      };
      expect(body.items.map((i) => [i.youtubeId, i.positionSec])).toEqual([
        [v1, 83.4],
        [v2, 20],
      ]);
      expect(await (await bob.get('/me/history')).json()).toEqual({ items: [] });
    });

    it('取り込みは、同じ動画なら新しい方を残す。最大50件', async () => {
      const carol = as('carol');
      await carol.put(`/me/history/${v1}`, { instrument: 'guitar', positionSec: 5 });
      const items = Array.from({ length: 50 }, (_, i) => ({
        youtubeId: videoId(800 + i),
        instrument: 'bass',
        openedAt: `2026-01-01T00:00:${String(i).padStart(2, '0')}.000Z`,
        positionSec: i,
      }));
      // v1 は古い日時で送る → サーバーの新しい方が残る
      items[0] = {
        youtubeId: v1,
        instrument: 'bass',
        openedAt: '2020-01-01T00:00:00.000Z',
        positionSec: 999,
      };
      const res = await carol.post('/me/history/import', { items });
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        imported: number;
        history: { youtubeId: string; positionSec: number }[];
      };
      expect(body.imported).toBe(49);
      expect(body.history).toHaveLength(50);
      expect(body.history[0]).toMatchObject({ youtubeId: v1, positionSec: 5 });
    });

    it('1件削除と全削除', async () => {
      await alice.delete(`/me/history/${v2}`);
      expect(
        ((await (await alice.get('/me/history')).json()) as { items: unknown[] }).items,
      ).toHaveLength(1);
      await alice.delete('/me/history');
      expect(await (await alice.get('/me/history')).json()).toEqual({ items: [] });
    });
  });

  describe('区間', () => {
    it('作成すると末尾に並び、編集・削除できる', async () => {
      const a = (await (
        await alice.post('/me/loops', {
          youtubeId: v1,
          name: 'イントロ',
          startSec: 0,
          endSec: 12.5,
        })
      ).json()) as { loopId: string; pos: string };
      const b = (await (
        await alice.post('/me/loops', { youtubeId: v1, name: 'サビ', startSec: 72, endSec: 96 })
      ).json()) as { loopId: string; pos: string };
      expect(a.pos < b.pos).toBe(true);

      const list = (await (await alice.get(`/me/loops?v=${v1}`)).json()) as {
        items: { name: string }[];
      };
      expect(list.items.map((l) => l.name)).toEqual(['イントロ', 'サビ']);

      const edited = await alice.patch(`/me/loops/${b.loopId}`, {
        name: 'ラスサビ',
        memo: 'ゆっくり',
      });
      expect(await edited.json()).toMatchObject({
        name: 'ラスサビ',
        memo: 'ゆっくり',
        startSec: 72,
      });

      // 片方だけ変えても、A < B を保つ
      expect((await alice.patch(`/me/loops/${b.loopId}`, { startSec: 100 })).status).toBe(400);

      expect((await alice.delete(`/me/loops/${a.loopId}`)).status).toBe(204);
      const after = (await (await alice.get(`/me/loops?v=${v1}`)).json()) as { items: unknown[] };
      expect(after.items).toHaveLength(1);
    });

    it('他人の区間は見えず、編集・削除は 404', async () => {
      const mine = (await (
        await alice.post('/me/loops', { youtubeId: v2, startSec: 1, endSec: 2 })
      ).json()) as { loopId: string };
      expect(await (await bob.get(`/me/loops?v=${v2}`)).json()).toEqual({ items: [] });
      expect((await bob.patch(`/me/loops/${mine.loopId}`, { name: '横取り' })).status).toBe(404);
      expect((await bob.delete(`/me/loops/${mine.loopId}`)).status).toBe(404);
      const still = (await (await alice.get(`/me/loops?v=${v2}`)).json()) as {
        items: { name: string }[];
      };
      expect(still.items).toHaveLength(1);
    });

    it('1動画50個を超えると 409', async () => {
      const dave = as('dave');
      for (let i = 0; i < 50; i++) {
        await dave.post('/me/loops', { youtubeId: v1, startSec: i, endSec: i + 1 });
      }
      const res = await dave.post('/me/loops', { youtubeId: v1, startSec: 60, endSec: 61 });
      expect(res.status).toBe(409);
      expect(await res.json()).toMatchObject({ error: { code: 'limit_reached' } });
    });
  });
});

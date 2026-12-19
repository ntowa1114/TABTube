import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, videoId } from './helpers/app';
import { setupTestDb } from './helpers/db';

const testDb = await setupTestDb();
afterAll(() => testDb?.teardown());

const FAKE_ID = '01ZZZZZZZZZZZZZZZZZZZZZZZZ';

describe('ログインしていないとき（DB 不要）', () => {
  const { as } = createTestApp(null);
  it.each([
    ['post', '/playlists'],
    ['get', '/me/playlists'],
    ['get', '/me/uploads'],
    ['patch', `/playlists/${FAKE_ID}`],
    ['delete', `/playlists/${FAKE_ID}`],
    ['post', `/playlists/${FAKE_ID}/items`],
    ['post', `/playlists/${FAKE_ID}/copy`],
  ] as const)('%s %s は 401', async (method, path) => {
    expect((await as(null)[method](path, {})).status).toBe(401);
  });
});

interface Pl {
  id: string;
  name: string;
  visibility: string;
  itemCount: number;
  firstYoutubeId: string | null;
}
interface Detail {
  isOwner: boolean;
  items: { itemId: string; youtubeId: string; instrument: string; pos: string; video: unknown }[];
}

describe.skipIf(!testDb)('プレイリスト（DynamoDB）', () => {
  const { as, youtube } = createTestApp(testDb?.db ?? null);
  const alice = as('pl-alice');
  const bob = as('pl-bob');
  const guest = as(null);
  const [v1, v2, v3] = [901, 902, 903].map((n) => youtube.add(videoId(n)));

  beforeAll(async () => {
    for (const id of [v1, v2, v3]) {
      await alice.post('/videos', {
        youtubeId: id,
        songTitle: `曲${id}`,
        artist: { name: 'プレイリスト用アーティスト' },
        instruments: ['guitar', 'bass'],
      });
    }
  });

  it('自分が登録した動画を新しい順に返す', async () => {
    const { items } = (await (await alice.get('/me/uploads')).json()) as {
      items: { youtubeId: string; artist: { name: string }; isMine: boolean }[];
    };
    expect(items.map((v) => v.youtubeId)).toEqual([v3, v2, v1]);
    expect(items[0]).toMatchObject({
      artist: { name: 'プレイリスト用アーティスト' },
      isMine: true,
    });
    expect(await (await bob.get('/me/uploads')).json()).toEqual({ items: [] });
  });

  const create = async (name = '練習用', visibility = 'private') =>
    (await (await alice.post('/playlists', { name, visibility })).json()) as Pl;

  it('作成・曲の追加・並び替え・楽器の変更・削除と、一覧の曲数・先頭の動画', async () => {
    const pl = await create();
    expect(pl).toMatchObject({ name: '練習用', visibility: 'private', itemCount: 0 });

    const a = (await (
      await alice.post(`/playlists/${pl.id}/items`, { youtubeId: v1, instrument: 'guitar' })
    ).json()) as { itemId: string; pos: string };
    const b = (await (
      await alice.post(`/playlists/${pl.id}/items`, { youtubeId: v2, instrument: 'bass' })
    ).json()) as { itemId: string; pos: string };
    expect(a.pos < b.pos).toBe(true);

    expect(await (await alice.get(`/me/playlists/with/${v2}`)).json()).toEqual({
      items: [{ playlistId: pl.id, itemId: b.itemId }],
    });
    expect(await (await bob.get(`/me/playlists/with/${v2}`)).json()).toEqual({ items: [] });

    // D-09：同じ動画は 409
    const dup = await alice.post(`/playlists/${pl.id}/items`, {
      youtubeId: v1,
      instrument: 'bass',
    });
    expect(dup.status).toBe(409);
    expect(await dup.json()).toMatchObject({ error: { code: 'conflict' } });
    // 登録されていない動画は 404
    expect(
      (
        await alice.post(`/playlists/${pl.id}/items`, {
          youtubeId: videoId(999),
          instrument: 'guitar',
        })
      ).status,
    ).toBe(404);

    // b を先頭へ（a より前の位置）
    const moved = await alice.patch(`/playlists/${pl.id}/items/${b.itemId}`, {
      pos: 'Zz',
      instrument: 'guitar',
    });
    expect(moved.status).toBe(200);

    const detail = (await (await alice.get(`/playlists/${pl.id}`)).json()) as Detail;
    expect(detail.isOwner).toBe(true);
    expect(detail.items.map((i) => [i.youtubeId, i.instrument])).toEqual([
      [v2, 'guitar'],
      [v1, 'guitar'],
    ]);
    expect(detail.items[0]!.video).toMatchObject({
      songTitle: `曲${v2}`,
      artist: { name: 'プレイリスト用アーティスト' },
    });

    const listed = (
      (await (await alice.get('/me/playlists')).json()) as { items: Pl[] }
    ).items.find((p) => p.id === pl.id);
    expect(listed).toMatchObject({ itemCount: 2, firstYoutubeId: v2 });

    expect((await alice.delete(`/playlists/${pl.id}/items/${b.itemId}`)).status).toBe(204);
    const after = ((await (await alice.get('/me/playlists')).json()) as { items: Pl[] }).items.find(
      (p) => p.id === pl.id,
    );
    expect(after).toMatchObject({ itemCount: 1, firstYoutubeId: v1 });
  });

  it('非公開のリストは、他人にも未ログインにも 404。存在も明かさない', async () => {
    const pl = await create('ひみつ');
    expect((await bob.get(`/playlists/${pl.id}`)).status).toBe(404);
    expect((await guest.get(`/playlists/${pl.id}`)).status).toBe(404);
    expect((await bob.patch(`/playlists/${pl.id}`, { name: '乗っ取り' })).status).toBe(404);
    expect((await bob.delete(`/playlists/${pl.id}`)).status).toBe(404);
    expect(
      (await bob.post(`/playlists/${pl.id}/items`, { youtubeId: v3, instrument: 'guitar' })).status,
    ).toBe(404);
    expect((await bob.post(`/playlists/${pl.id}/copy`)).status).toBe(404);
    expect((await alice.get(`/playlists/${pl.id}`)).status).toBe(200);
  });

  it('リンク共有にすると未ログインでも見られ、他人はコピーできる（コピーは非公開）', async () => {
    const pl = await create('みんなの練習');
    await alice.post(`/playlists/${pl.id}/items`, { youtubeId: v3, instrument: 'bass' });
    const patched = await alice.patch(`/playlists/${pl.id}`, { visibility: 'link' });
    expect(await patched.json()).toMatchObject({ visibility: 'link' });

    const shared = (await (await guest.get(`/playlists/${pl.id}`)).json()) as Detail;
    expect(shared.isOwner).toBe(false);
    expect(shared.items.map((i) => i.youtubeId)).toEqual([v3]);
    // 共有されていても、他人は編集できない
    expect((await bob.patch(`/playlists/${pl.id}`, { name: '乗っ取り' })).status).toBe(404);

    const copy = (await (await bob.post(`/playlists/${pl.id}/copy`)).json()) as Pl;
    expect(copy).toMatchObject({
      name: 'みんなの練習',
      visibility: 'private',
      itemCount: 1,
      firstYoutubeId: v3,
    });
    const mine = (await (await bob.get(`/playlists/${copy.id}`)).json()) as Detail;
    expect(mine.isOwner).toBe(true);
    expect(mine.items[0]).toMatchObject({ youtubeId: v3, instrument: 'bass' });
  });

  it('削除すると曲ごと消え、一覧からも消える', async () => {
    const pl = await create('消すもの');
    await alice.post(`/playlists/${pl.id}/items`, { youtubeId: v1, instrument: 'guitar' });
    expect((await alice.delete(`/playlists/${pl.id}`)).status).toBe(204);
    expect((await alice.get(`/playlists/${pl.id}`)).status).toBe(404);
    const list = ((await (await alice.get('/me/playlists')).json()) as { items: Pl[] }).items;
    expect(list.some((p) => p.id === pl.id)).toBe(false);
  });

  it('プレイリストは50個まで（超えると 409）', async () => {
    const carol = as('pl-carol');
    for (let i = 0; i < 50; i++)
      await carol.post('/playlists', { name: `リスト${i}`, visibility: 'private' });
    const res = await carol.post('/playlists', { name: '51個目', visibility: 'private' });
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: { code: 'limit_reached' } });
  });
});

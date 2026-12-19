import { afterAll, describe, expect, it } from 'vitest';
import { createTestApp, videoId } from './helpers/app';
import { setupTestDb } from './helpers/db';

const testDb = await setupTestDb();
afterAll(() => testDb?.teardown());

describe('ログインしていないとき（DB 不要）', () => {
  const { as } = createTestApp(null);

  it('登録は 401', async () => {
    const res = await as(null).post('/videos', {});
    expect(res.status).toBe(401);
  });

  it('URL の下調べは 401', async () => {
    expect((await as(null).get(`/youtube/videos/${videoId(1)}`)).status).toBe(401);
  });

  it('入力が不正なら 400', async () => {
    const res = await as('u1').post('/videos', { youtubeId: videoId(1), songTitle: '' });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: 'validation' } });
  });

  it('動画IDの形式が違えば 404', async () => {
    expect((await as('u1').get('/youtube/videos/abc')).status).toBe(404);
  });
});

describe.skipIf(!testDb)('動画とアーティスト（DynamoDB）', () => {
  const { as, youtube } = createTestApp(testDb?.db ?? null);
  let n = 100;
  const newVideo = (overrides = {}) => youtube.add(videoId(n++), overrides);
  const register = (id: string, artist: object = { name: 'あいみょん' }, sub = 'u1') =>
    as(sub).post('/videos', {
      youtubeId: id,
      songTitle: 'マリーゴールド',
      artist,
      instruments: ['bass', 'guitar'],
    });

  it('新しいアーティストで登録できる（楽器は表示順に並べる）', async () => {
    const id = newVideo();
    const res = await register(id);
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({
      youtubeId: id,
      songTitle: 'マリーゴールド',
      artist: { name: 'あいみょん' },
      instruments: ['guitar', 'bass'],
      status: 'active',
      durationSec: 240,
      isMine: true,
    });
  });

  it('同じ動画の2回目は 409', async () => {
    const id = newVideo();
    expect((await register(id)).status).toBe(201);
    const res = await register(id, { name: 'あいみょん' }, 'u2');
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({
      error: { code: 'conflict', message: 'この動画はすでに登録されています' },
    });
  });

  it('表記ゆれのある同じアーティスト名は、既存のアーティストにまとめる', async () => {
    const a = (await (await register(newVideo(), { name: 'Mrs. GREEN APPLE' })).json()) as {
      artist: { id: string };
    };
    const b = (await (await register(newVideo(), { name: 'mrs green apple' })).json()) as {
      artist: { id: string; name: string };
    };
    expect(b.artist).toEqual({ id: a.artist.id, name: 'Mrs. GREEN APPLE' });
  });

  it('既存のアーティストを ID で指定できる。無い ID は 400', async () => {
    const first = (await (await register(newVideo(), { name: 'YOASOBI' })).json()) as {
      artist: { id: string };
    };
    expect((await register(newVideo(), { id: first.artist.id })).status).toBe(201);
    const res = await register(newVideo(), { id: '01ZZZZZZZZZZZZZZZZZZZZZZZZ' });
    expect(res.status).toBe(400);
  });

  it.each([
    [{ embeddable: false }, 'この動画は埋め込みが許可されていないため登録できません'],
    [{ privacyStatus: 'private' }, 'この動画は非公開のため登録できません'],
    [{ liveBroadcastContent: 'live' }, 'ライブ配信中の動画は登録できません'],
    [{ madeForKids: true }, '子ども向けに設定されている動画は登録できません'],
  ])('登録できない動画は 422（%o）', async (overrides, message) => {
    const res = await register(newVideo(overrides));
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: { code: 'youtube_unavailable', message } });
  });

  it('YouTube に無い動画は 422（削除済み）', async () => {
    const res = await register(videoId(99_999));
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ error: { message: 'この動画は削除されています' } });
  });

  it('URL の下調べ：タイトルから初期値を作り、既存のアーティストなら順番を入れ替える', async () => {
    await register(newVideo(), { name: 'ヨルシカ' });
    const id = newVideo({ title: '【TAB譜】ヨルシカ / ただ君に晴れ【ベース】' });
    const res = await as('u1').get(`/youtube/videos/${id}`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toMatchObject({
      registrable: true,
      registered: null,
      suggestion: { songTitle: 'ただ君に晴れ', artistName: 'ヨルシカ', instruments: ['bass'] },
    });
    expect((body.suggestion as { artistId: string | null }).artistId).not.toBeNull();
  });

  it('URL の下調べ：登録済みなら registered を返し、registrable は false', async () => {
    const id = newVideo();
    await register(id);
    const body = (await (await as('u2').get(`/youtube/videos/${id}`)).json()) as {
      registrable: boolean;
      registered: { youtubeId: string; isMine: boolean };
    };
    expect(body.registrable).toBe(false);
    expect(body.registered).toMatchObject({ youtubeId: id, isMine: false });
  });

  it('編集できるのは登録した人と管理者だけ（他人には 404）', async () => {
    const id = newVideo();
    await register(id, { name: 'あいみょん' }, 'owner');
    expect((await as('other').patch(`/videos/${id}`, { songTitle: '別名' })).status).toBe(404);

    const mine = await as('owner').patch(`/videos/${id}`, { songTitle: '愛を伝えたいだとか' });
    expect(mine.status).toBe(200);
    expect(await mine.json()).toMatchObject({ songTitle: '愛を伝えたいだとか' });

    const admin = await as('admin', { admin: true }).patch(`/videos/${id}`, {
      artist: { name: '別のアーティスト' },
      instruments: ['drums'],
    });
    expect(admin.status).toBe(200);
    expect(await admin.json()).toMatchObject({
      artist: { name: '別のアーティスト' },
      instruments: ['drums'],
    });
  });

  it('楽器の追加は、ない楽器だけ足す（誰でも）', async () => {
    const id = newVideo();
    await register(id);
    const res = await as('someone').post(`/videos/${id}/instruments`, {
      instruments: ['bass', 'keyboard'],
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ instruments: ['guitar', 'bass', 'keyboard'] });
  });

  it('未登録の動画の取得・楽器の追加は 404', async () => {
    expect((await as('u1').get(`/videos/${videoId(88_888)}`)).status).toBe(404);
    expect(
      (await as('u1').post(`/videos/${videoId(88_888)}/instruments`, { instruments: ['bass'] }))
        .status,
    ).toBe(404);
  });
});

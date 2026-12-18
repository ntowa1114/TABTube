import { afterAll, describe, expect, it } from 'vitest';
import { decodeHtmlEntities, YouTubeApiError } from '../src/youtube/client';
import { jstDate } from '../src/services/youtube-search';
import { createTestApp, videoId } from './helpers/app';
import { setupTestDb } from './helpers/db';

const testDb = await setupTestDb();
afterAll(() => testDb?.teardown());

describe('小さな関数（DB 不要）', () => {
  it('日付は日本時間で切り替わる', () => {
    expect(jstDate(new Date('2026-12-18T14:59:59Z'))).toBe('2026-12-18');
    expect(jstDate(new Date('2026-12-18T15:00:00Z'))).toBe('2026-12-19');
  });

  it('検索結果のタイトルの HTML エスケープを戻す', () => {
    expect(
      decodeHtmlEntities('Tom &amp; Jerry &quot;TAB&quot; &#39;x&#39; &#x2665; &unknown;'),
    ).toBe('Tom & Jerry "TAB" \'x\' ♥ &unknown;');
  });

  it('ログインしていなければ 401', async () => {
    const { as } = createTestApp(null);
    expect((await as(null).get('/youtube/search?q=lemon')).status).toBe(401);
    expect((await as(null).get('/youtube/quota')).status).toBe(401);
  });
});

let seq = 0;
/** テストごとに別の検索語（キャッシュを共有しないため） */
const uniqueQuery = (base: string) => `${base} ${Date.now().toString(36)}${seq++}`;

interface SearchBody {
  items: { youtubeId: string; registered: boolean }[];
  fromCache: boolean;
  quota: { remaining: number; limit: number };
}

describe.skipIf(!testDb)('YouTube 検索（DynamoDB）', () => {
  it('2回目の同じ検索はキャッシュから返し、YouTube も回数も使わない', async () => {
    const { as, youtube } = createTestApp(testDb!.db);
    const user = as('yt-alice');
    youtube.add(videoId(951));
    const q = uniqueQuery('Lemon');

    const first = (await (
      await user.get(`/youtube/search?q=${encodeURIComponent(q)}`)
    ).json()) as SearchBody;
    expect(first).toMatchObject({ fromCache: false, quota: { remaining: 9, limit: 10 } });
    expect(youtube.searches).toEqual([`${q} TAB`]);

    // 表記ゆれ（全角・大文字）も同じキャッシュ
    const variant = q.toUpperCase().replace('L', 'Ｌ');
    const second = (await (
      await user.get(`/youtube/search?q=${encodeURIComponent(variant)}`)
    ).json()) as SearchBody;
    expect(second).toMatchObject({ fromCache: true, quota: { remaining: 9 } });
    expect(youtube.searches).toHaveLength(1);

    // 「TAB」を付けない検索は別のキャッシュ
    await user.get(`/youtube/search?q=${encodeURIComponent(q)}&tab=0`);
    expect(youtube.searches).toEqual([`${q} TAB`, q]);
    expect(await (await user.get('/youtube/quota')).json()).toEqual({ remaining: 8, limit: 10 });
  });

  it('24時間たつとキャッシュは使わない', async () => {
    const { as, youtube, advance } = createTestApp(testDb!.db);
    const user = as('yt-bob');
    const q = uniqueQuery('マリーゴールド');
    await user.get(`/youtube/search?q=${encodeURIComponent(q)}`);
    advance(24 * 3600_000 + 1000);
    await user.get(`/youtube/search?q=${encodeURIComponent(q)}`);
    expect(youtube.searches).toHaveLength(2);
  });

  it('登録済みの動画には印が付く（キャッシュから返すときも最新）', async () => {
    const { as, youtube } = createTestApp(testDb!.db);
    const user = as('yt-carol');
    const [a, b] = [youtube.add(videoId(961)), youtube.add(videoId(962))];
    const q = uniqueQuery('印');
    const before = (await (
      await user.get(`/youtube/search?q=${encodeURIComponent(q)}`)
    ).json()) as SearchBody;
    expect(before.items.map((i) => [i.youtubeId, i.registered])).toEqual([
      [a, false],
      [b, false],
    ]);

    await user.post('/videos', {
      youtubeId: b,
      songTitle: '曲',
      artist: { name: '検索テスト' },
      instruments: ['guitar'],
    });
    const after = (await (
      await user.get(`/youtube/search?q=${encodeURIComponent(q)}`)
    ).json()) as SearchBody;
    expect(after.fromCache).toBe(true);
    expect(after.items.map((i) => [i.youtubeId, i.registered])).toEqual([
      [a, false],
      [b, true],
    ]);
  });

  it('1日10回まで。日本時間の0時に戻る', async () => {
    const { as, advance } = createTestApp(testDb!.db);
    const user = as('yt-dave');
    for (let i = 0; i < 10; i++) {
      expect(
        (await user.get(`/youtube/search?q=${encodeURIComponent(uniqueQuery('q'))}`)).status,
      ).toBe(200);
    }
    const over = await user.get(`/youtube/search?q=${encodeURIComponent(uniqueQuery('q'))}`);
    expect(over.status).toBe(409);
    expect(await over.json()).toMatchObject({ error: { code: 'limit_reached' } });
    expect(await (await user.get('/youtube/quota')).json()).toEqual({ remaining: 0, limit: 10 });

    // 時計は 2026-12-18T00:00Z（日本時間 9:00）から始まる。15時間進めると日本時間の翌日
    advance(15 * 3600_000);
    expect(await (await user.get('/youtube/quota')).json()).toEqual({ remaining: 10, limit: 10 });
  });

  it('YouTube の上限切れのときは 503 で、回数は戻す', async () => {
    const { as, youtube } = createTestApp(testDb!.db);
    const user = as('yt-erin');
    youtube.failNextSearch = new YouTubeApiError(403, 'quotaExceeded', 'quota');
    const res = await user.get(`/youtube/search?q=${encodeURIComponent(uniqueQuery('x'))}`);
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ error: { code: 'service_unavailable' } });
    expect(await (await user.get('/youtube/quota')).json()).toEqual({ remaining: 10, limit: 10 });
  });

  it('記号だけの検索語は 400', async () => {
    const { as } = createTestApp(testDb!.db);
    expect((await as('yt-frank').get('/youtube/search?q=%21%21%21')).status).toBe(400);
  });
});

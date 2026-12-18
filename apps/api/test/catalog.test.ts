import { gunzipSync } from 'node:zlib';
import { UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { catalogSchema, type CatalogManifest } from '@tabtube/shared';
import { afterAll, describe, expect, it } from 'vitest';
import {
  buildCatalog,
  catalogHash,
  generateCatalog,
  type CatalogStorage,
} from '../src/jobs/catalog';
import { createTestApp, videoId } from './helpers/app';
import { setupTestDb } from './helpers/db';

const testDb = await setupTestDb();
afterAll(() => testDb?.teardown());

const A1 = '01AAAAAAAAAAAAAAAAAAAAAAAA';
const artist = {
  PK: `ARTIST#${A1}`,
  SK: 'META',
  artistId: A1,
  name: '米津玄師',
  kana: 'よねづけんし',
  aliases: ['Kenshi Yonezu'],
};
const video = (id: string, overrides: Record<string, unknown> = {}) => ({
  PK: `VIDEO#${id}`,
  SK: 'META',
  youtubeId: id,
  songTitle: 'Lemon',
  artistId: A1,
  instruments: ['guitar'],
  status: 'active',
  ytDurationSec: 255,
  createdAt: '2026-12-18T00:00:00.000Z',
  ...overrides,
});

describe('buildCatalog', () => {
  it('動画とアーティストを結合し、検索用の文字列を作る', () => {
    const catalog = buildCatalog(
      [artist, video(videoId(1)), { PK: `VIDEO#${videoId(1)}`, SK: 'STATS', favoriteCount: 3 }],
      '2026-12-18T01:00:00.000Z',
    );
    expect(catalogSchema.parse(catalog)).toEqual({
      v: 1,
      generatedAt: '2026-12-18T01:00:00.000Z',
      artists: [
        {
          id: A1,
          name: '米津玄師',
          kana: 'よねづけんし',
          aliases: ['Kenshi Yonezu'],
          norm: '米津玄師 よねづけんし kenshiyonezu',
        },
      ],
      videos: [
        {
          id: videoId(1),
          t: 'Lemon',
          a: A1,
          i: ['guitar'],
          f: 3,
          d: 255,
          c: '2026-12-18T00:00:00.000Z',
          n: 'lemon 米津玄師 よねづけんし kenshiyonezu',
        },
      ],
    });
  });

  it('active 以外の動画と、動画のないアーティストは出さない。新しい順', () => {
    const catalog = buildCatalog(
      [
        artist,
        {
          ...artist,
          PK: 'ARTIST#01BBBBBBBBBBBBBBBBBBBBBBBB',
          artistId: '01BBBBBBBBBBBBBBBBBBBBBBBB',
        },
        video(videoId(1), { createdAt: '2026-12-01T00:00:00.000Z' }),
        video(videoId(2), { createdAt: '2026-12-10T00:00:00.000Z' }),
        video(videoId(3), { status: 'hidden' }),
        video(videoId(4), { status: 'unavailable' }),
      ],
      '2026-12-18T01:00:00.000Z',
    );
    expect(catalog.videos.map((v) => v.id)).toEqual([videoId(2), videoId(1)]);
    expect(catalog.artists.map((a) => a.id)).toEqual([A1]);
  });

  it('ハッシュは generatedAt に左右されない', () => {
    const items = [artist, video(videoId(1))];
    const a = catalogSchema.parse(buildCatalog(items, '2026-12-18T01:00:00.000Z'));
    const b = catalogSchema.parse(buildCatalog(items, '2026-12-18T02:00:00.000Z'));
    expect(catalogHash(a)).toBe(catalogHash(b));
  });
});

class MemoryStorage implements CatalogStorage {
  manifest: CatalogManifest | null = null;
  files = new Map<string, Buffer>();
  superseded: string[] = [];
  async readManifest() {
    return this.manifest;
  }
  async putCatalog(key: string, gz: Buffer) {
    this.files.set(key, gz);
  }
  async putManifest(m: CatalogManifest) {
    this.manifest = m;
  }
  async markSuperseded(key: string) {
    this.superseded.push(key);
  }
  catalog() {
    const key = this.manifest!.url.slice(1);
    return catalogSchema.parse(JSON.parse(gunzipSync(this.files.get(key)!).toString()));
  }
}

describe.skipIf(!testDb)('generateCatalog（DynamoDB）', () => {
  const { as, youtube } = createTestApp(testDb?.db ?? null);
  const storage = new MemoryStorage();

  it('登録した動画が載り、変わらなければ置き直さない。変われば古い版に印を付ける', async () => {
    const id1 = youtube.add(videoId(501));
    await as('u1').post('/videos', {
      youtubeId: id1,
      songTitle: 'マリーゴールド',
      artist: { name: 'あいみょん' },
      instruments: ['guitar'],
    });

    const first = await generateCatalog(testDb!.db, storage);
    expect(first).toMatchObject({ changed: true, count: 1 });
    expect(storage.catalog().videos[0]).toMatchObject({ id: id1, t: 'マリーゴールド', f: 0 });

    const again = await generateCatalog(testDb!.db, storage);
    expect(again).toMatchObject({ changed: false, url: first.url });

    // 非表示にするとカタログから消え、前の版は superseded になる
    await testDb!.db.doc.send(
      new UpdateCommand({
        TableName: testDb!.db.table,
        Key: { PK: `VIDEO#${id1}`, SK: 'META' },
        UpdateExpression: 'SET #s = :hidden',
        ExpressionAttributeNames: { '#s': 'status' },
        ExpressionAttributeValues: { ':hidden': 'hidden' },
      }),
    );
    const third = await generateCatalog(testDb!.db, storage);
    expect(third).toMatchObject({ changed: true, count: 0 });
    expect(storage.superseded).toEqual([first.url.slice(1)]);
  });
});

import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { ScanCommand } from '@aws-sdk/lib-dynamodb';
import { catalogSchema, normalize, type Catalog, type CatalogManifest } from '@tabtube/shared';
import type { Db } from '../db/client';
import type { ArtistItem, VideoItem } from '../services/library';

/** カタログ（11-backend-spec.md §4）を組み立てる。DB に触れない純粋な処理 */
export function buildCatalog(
  items: Record<string, unknown>[],
  generatedAt: string,
): Omit<Catalog, 'generatedAt'> & { generatedAt: string } {
  const artists = new Map<string, ArtistItem>();
  const videos = new Map<string, VideoItem>();
  const favorites = new Map<string, number>();

  for (const item of items) {
    const pk = String(item.PK);
    if (pk.startsWith('ARTIST#') && item.SK === 'META') {
      artists.set(String(item.artistId), item as unknown as ArtistItem);
    } else if (pk.startsWith('VIDEO#') && item.SK === 'META') {
      videos.set(String(item.youtubeId), item as unknown as VideoItem);
    } else if (pk.startsWith('VIDEO#') && item.SK === 'STATS') {
      favorites.set(pk.slice('VIDEO#'.length), Number(item.favoriteCount ?? 0));
    }
  }

  const artistNorm = (a: ArtistItem) =>
    [a.name, a.kana, ...(a.aliases ?? [])]
      .filter((v): v is string => !!v)
      .map(normalize)
      .filter(Boolean)
      .join(' ');

  const activeVideos = [...videos.values()]
    .filter((v) => v.status === 'active' && artists.has(v.artistId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const usedArtistIds = new Set(activeVideos.map((v) => v.artistId));

  return {
    v: 1,
    generatedAt,
    artists: [...artists.values()]
      .filter((a) => usedArtistIds.has(a.artistId))
      .sort((a, b) => a.artistId.localeCompare(b.artistId))
      .map((a) => ({
        id: a.artistId,
        name: a.name,
        ...(a.kana ? { kana: a.kana } : {}),
        ...(a.aliases?.length ? { aliases: a.aliases } : {}),
        norm: artistNorm(a),
      })),
    videos: activeVideos.map((v) => ({
      id: v.youtubeId,
      t: v.songTitle,
      a: v.artistId,
      i: v.instruments,
      f: favorites.get(v.youtubeId) ?? 0,
      ...(v.ytDurationSec !== undefined ? { d: v.ytDurationSec } : {}),
      c: v.createdAt,
      n: `${normalize(v.songTitle)} ${artistNorm(artists.get(v.artistId)!)}`,
    })),
  };
}

/** 内容が同じなら同じハッシュ（generatedAt は含めない）。ファイル名に使う */
export function catalogHash(catalog: Catalog): string {
  const { generatedAt: _ignored, ...content } = catalog;
  return createHash('sha256').update(JSON.stringify(content)).digest('hex').slice(0, 8);
}

export interface CatalogStorage {
  readManifest(): Promise<CatalogManifest | null>;
  /** gzip 済みの本体を置く（長期キャッシュ） */
  putCatalog(key: string, gz: Buffer): Promise<void>;
  putManifest(manifest: CatalogManifest): Promise<void>;
  /** 置き換わった古い版に印を付ける（7日後にライフサイクルで消える） */
  markSuperseded(key: string): Promise<void>;
}

async function scanCatalogItems(db: Db): Promise<Record<string, unknown>[]> {
  const items: Record<string, unknown>[] = [];
  let startKey: Record<string, unknown> | undefined;
  do {
    const res = await db.doc.send(
      new ScanCommand({
        TableName: db.table,
        FilterExpression:
          '(begins_with(PK, :video) AND (SK = :meta OR SK = :stats)) OR (begins_with(PK, :artist) AND SK = :meta)',
        ExpressionAttributeValues: {
          ':video': 'VIDEO#',
          ':artist': 'ARTIST#',
          ':meta': 'META',
          ':stats': 'STATS',
        },
        ExclusiveStartKey: startKey,
      }),
    );
    items.push(...((res.Items ?? []) as Record<string, unknown>[]));
    startKey = res.LastEvaluatedKey;
  } while (startKey);
  return items;
}

export interface GenerateResult {
  changed: boolean;
  url: string;
  count: number;
}

/** テーブルを読んでカタログを作り、内容が変わっていれば新しい版とマニフェストを置く */
export async function generateCatalog(
  db: Db,
  storage: CatalogStorage,
  now: Date = new Date(),
): Promise<GenerateResult> {
  const catalog = catalogSchema.parse(buildCatalog(await scanCatalogItems(db), now.toISOString()));
  const hash = catalogHash(catalog);
  const key = `catalog/catalog.${hash}.json`;
  const url = `/${key}`;

  const current = await storage.readManifest();
  if (current?.url === url) return { changed: false, url, count: catalog.videos.length };

  await storage.putCatalog(key, gzipSync(JSON.stringify(catalog)));
  await storage.putManifest({
    url,
    count: catalog.videos.length,
    generatedAt: catalog.generatedAt,
  });
  if (current) await storage.markSuperseded(current.url.replace(/^\//, ''));
  return { changed: true, url, count: catalog.videos.length };
}

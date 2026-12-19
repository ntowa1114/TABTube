import {
  BatchGetCommand,
  DeleteCommand,
  ScanCommand,
  TransactWriteCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import type { TransactWriteCommandInput } from '@aws-sdk/lib-dynamodb';
import { normalize, type UpdateArtistInput, type VideoStatus } from '@tabtube/shared';
import { failedConditionIndexes } from '../db/errors';
import { keys } from '../db/keys';
import { batchWriteAll, queryAll } from '../db/query';
import type { Deps } from '../deps';
import { HttpError } from '../errors';
import { getArtistItem, getVideoItem, type ArtistItem, type VideoItem } from './library';

type TransactItem = NonNullable<TransactWriteCommandInput['TransactItems']>[number];

async function scanAll<T>(deps: Deps, filter: string, values: Record<string, unknown>) {
  const items: T[] = [];
  let startKey: Record<string, unknown> | undefined;
  do {
    const res = await deps.db.doc.send(
      new ScanCommand({
        TableName: deps.db.table,
        FilterExpression: filter,
        ExpressionAttributeValues: values,
        ExclusiveStartKey: startKey,
      }),
    );
    items.push(...((res.Items ?? []) as T[]));
    startKey = res.LastEvaluatedKey;
  } while (startKey);
  return items;
}

async function getArtists(deps: Deps, ids: string[]) {
  const map = new Map<string, ArtistItem>();
  const unique = [...new Set(ids)];
  for (let i = 0; i < unique.length; i += 100) {
    const res = await deps.db.doc.send(
      new BatchGetCommand({
        RequestItems: {
          [deps.db.table]: { Keys: unique.slice(i, i + 100).map((id) => keys.artist(id)) },
        },
      }),
    );
    for (const a of (res.Responses?.[deps.db.table] ?? []) as ArtistItem[]) map.set(a.artistId, a);
  }
  return map;
}

const artistNorms = (a: Pick<ArtistItem, 'name' | 'aliases'>) =>
  [...new Set([a.name, ...(a.aliases ?? [])].map(normalize))].filter(Boolean);

// ---- 動画 ---------------------------------------------------------------------

/** 一覧（Scan＋絞り込み。件数が小さい前提）。新しい順に最大200件 */
export async function listVideos(deps: Deps, input: { q?: string; status?: VideoStatus }) {
  const videos = await scanAll<VideoItem>(deps, 'begins_with(PK, :video) AND SK = :meta', {
    ':video': 'VIDEO#',
    ':meta': 'META',
  });
  const artists = await getArtists(
    deps,
    videos.map((v) => v.artistId),
  );
  const q = input.q ? normalize(input.q) : '';
  const filtered = videos.filter((v) => {
    if (input.status && v.status !== input.status) return false;
    if (!q) return true;
    const artist = artists.get(v.artistId);
    return (
      v.youtubeId.toLowerCase() === input.q!.trim().toLowerCase() ||
      v.songTitleNorm.includes(q) ||
      (artist ? artistNorms(artist).some((n) => n.includes(q)) : false)
    );
  });
  const sorted = filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return {
    total: sorted.length,
    items: sorted.slice(0, 200).map((v) => ({
      youtubeId: v.youtubeId,
      songTitle: v.songTitle,
      artist: { id: v.artistId, name: artists.get(v.artistId)?.name ?? '' },
      instruments: v.instruments,
      status: v.status,
      ytTitle: v.ytTitle,
      createdBy: v.createdBy,
      createdAt: v.createdAt,
      updatedAt: v.updatedAt,
    })),
  };
}

/** 動画を消す。STATS・通報も一緒に。お気に入り・プレイリストの曲は残り、画面で「再生できません」になる */
export async function deleteVideo(deps: Deps, youtubeId: string) {
  const video = await getVideoItem(deps, youtubeId);
  if (!video) throw new HttpError('not_found', '動画が見つかりません');
  const reports = await queryAll<{ PK: string; SK: string }>(deps.db, `REPORT#${youtubeId}`, '');
  await batchWriteAll(deps.db, [
    ...reports.map((r) => ({ DeleteRequest: { Key: { PK: r.PK, SK: r.SK } } })),
    { DeleteRequest: { Key: keys.videoStats(youtubeId) } },
    { DeleteRequest: { Key: keys.video(youtubeId) } },
  ]);
}

// ---- アーティスト -------------------------------------------------------------

/** 全員分。件数は、非表示や再生不可の動画も含む */
export async function listArtists(deps: Deps) {
  const rows = await scanAll<ArtistItem | VideoItem>(
    deps,
    '(begins_with(PK, :artist) OR begins_with(PK, :video)) AND SK = :meta',
    { ':artist': 'ARTIST#', ':video': 'VIDEO#', ':meta': 'META' },
  );
  const counts = new Map<string, number>();
  for (const row of rows) {
    if ('youtubeId' in row) counts.set(row.artistId, (counts.get(row.artistId) ?? 0) + 1);
  }
  return rows
    .filter((row): row is ArtistItem => !('youtubeId' in row))
    .map((a) => ({
      id: a.artistId,
      name: a.name,
      kana: a.kana ?? '',
      aliases: a.aliases ?? [],
      videoCount: counts.get(a.artistId) ?? 0,
    }))
    .sort((a, b) => b.videoCount - a.videoCount || a.name.localeCompare(b.name, 'ja'));
}

/** 名前・読み・別名の変更。名前の索引も付け替える */
export async function updateArtist(deps: Deps, artistId: string, input: UpdateArtistInput) {
  const current = await getArtistItem(deps, artistId);
  if (!current) throw new HttpError('not_found', 'アーティストが見つかりません');
  const next = {
    name: input.name ?? current.name,
    kana: input.kana !== undefined ? input.kana || undefined : current.kana,
    aliases: input.aliases !== undefined ? input.aliases : (current.aliases ?? []),
  };
  const nameNorm = normalize(next.name);
  if (!nameNorm) throw new HttpError('validation', 'アーティスト名を入力してください');

  const before = new Set(artistNorms(current));
  const after = new Set(artistNorms(next));
  const added = [...after].filter((n) => !before.has(n));
  const removed = [...before].filter((n) => !after.has(n));

  const table = deps.db.table;
  const items: TransactItem[] = [
    {
      Update: {
        TableName: table,
        Key: keys.artist(artistId),
        UpdateExpression: next.kana
          ? 'SET #name = :name, nameNorm = :norm, aliases = :aliases, kana = :kana'
          : 'SET #name = :name, nameNorm = :norm, aliases = :aliases REMOVE kana',
        ExpressionAttributeNames: { '#name': 'name' },
        ExpressionAttributeValues: {
          ':name': next.name,
          ':norm': nameNorm,
          ':aliases': next.aliases,
          ...(next.kana ? { ':kana': next.kana } : {}),
        },
      },
    },
    // 他のアーティストが使っている名前は 409
    ...added.map((norm): TransactItem => ({
      Put: {
        TableName: table,
        Item: { ...keys.artistName(norm), artistId },
        ConditionExpression: 'attribute_not_exists(PK) OR artistId = :me',
        ExpressionAttributeValues: { ':me': artistId },
      },
    })),
    ...removed.map((norm): TransactItem => ({
      Delete: {
        TableName: table,
        Key: keys.artistName(norm),
        ConditionExpression: 'attribute_not_exists(PK) OR artistId = :me',
        ExpressionAttributeValues: { ':me': artistId },
      },
    })),
  ];
  if (items.length > 100) throw new HttpError('validation', '別名が多すぎます');
  try {
    await deps.db.doc.send(new TransactWriteCommand({ TransactItems: items }));
  } catch (err) {
    if (failedConditionIndexes(err)) {
      throw new HttpError('conflict', 'アーティスト名か別名が、他のアーティストと重複しています');
    }
    throw err;
  }
  return { id: artistId, name: next.name, kana: next.kana ?? '', aliases: next.aliases };
}

/**
 * from を into にまとめる：from の名前と別名を into の別名に足し、名前の索引を into に向け、
 * 動画の artistId を付け替え、最後に from を消す。途中で失敗しても、もう一度実行すれば終わる
 */
export async function mergeArtists(deps: Deps, fromId: string, intoId: string) {
  const [from, into] = await Promise.all([
    getArtistItem(deps, fromId),
    getArtistItem(deps, intoId),
  ]);
  if (!from || !into) throw new HttpError('not_found', 'アーティストが見つかりません');
  const table = deps.db.table;

  // 1. into の別名に from の名前・別名を足す（正規化して同じものは足さない）
  const intoNorms = new Set(artistNorms(into));
  const aliases = [...(into.aliases ?? [])];
  for (const name of [from.name, ...(from.aliases ?? [])]) {
    const n = normalize(name);
    if (n && !intoNorms.has(n)) {
      intoNorms.add(n);
      aliases.push(name);
    }
  }
  await deps.db.doc.send(
    new UpdateCommand({
      TableName: table,
      Key: keys.artist(intoId),
      UpdateExpression: 'SET aliases = :aliases',
      ExpressionAttributeValues: { ':aliases': aliases },
    }),
  );

  // 2. 名前の索引を into に向ける
  await batchWriteAll(
    deps.db,
    artistNorms(from).map((norm) => ({
      PutRequest: { Item: { ...keys.artistName(norm), artistId: intoId } },
    })),
  );

  // 3. 動画を付け替える（カタログは Streams で作り直される）
  const videos = await scanAll<VideoItem>(
    deps,
    'begins_with(PK, :video) AND SK = :meta AND artistId = :from',
    { ':video': 'VIDEO#', ':meta': 'META', ':from': fromId },
  );
  const now = deps.now().toISOString();
  for (const v of videos) {
    await deps.db.doc
      .send(
        new UpdateCommand({
          TableName: table,
          Key: keys.video(v.youtubeId),
          UpdateExpression: 'SET artistId = :into, updatedAt = :now',
          ConditionExpression: 'artistId = :from',
          ExpressionAttributeValues: { ':into': intoId, ':from': fromId, ':now': now },
        }),
      )
      .catch((err: unknown) => {
        // 同時に別の付け替えがあったなら、そちらを優先する
        if ((err as Error).name !== 'ConditionalCheckFailedException') throw err;
      });
  }

  // 4. from を消す
  await deps.db.doc.send(new DeleteCommand({ TableName: table, Key: keys.artist(fromId) }));
  return { intoId, movedVideos: videos.length, aliases };
}

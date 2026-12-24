import {
  GetCommand,
  BatchGetCommand,
  QueryCommand,
  TransactWriteCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import type { TransactWriteCommandInput } from '@aws-sdk/lib-dynamodb';
import {
  normalize,
  parseTitle,
  sortInstruments,
  type CreateVideoInput,
  type Instrument,
  type ParsedTitle,
  type ParseTitleOptions,
  type AdminUpdateVideoInput,
  type VideoStatus,
} from '@tabtube/shared';
import type { AuthUser } from '../auth';
import { failedConditionIndexes, isConditionalCheckFailed } from '../db/errors';
import { keys } from '../db/keys';
import type { DataDeps, Deps } from '../deps';
import { HttpError } from '../errors';
import { UNAVAILABLE_MESSAGES, unavailableReason, type YouTubeVideo } from '../youtube/client';

type TransactItem = NonNullable<TransactWriteCommandInput['TransactItems']>[number];

export interface VideoItem {
  PK: string;
  SK: 'META';
  youtubeId: string;
  songTitle: string;
  songTitleNorm: string;
  artistId: string;
  instruments: Instrument[];
  status: VideoStatus;
  ytTitle: string;
  ytChannel: string;
  ytDurationSec?: number;
  ytFetchedAt: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  GSI1PK: string;
  GSI1SK: string;
}

export interface ArtistItem {
  PK: string;
  SK: 'META';
  artistId: string;
  name: string;
  kana?: string;
  aliases?: string[];
  nameNorm: string;
  createdAt: string;
}

export interface VideoDto {
  youtubeId: string;
  songTitle: string;
  artist: { id: string; name: string };
  instruments: Instrument[];
  status: VideoStatus;
  durationSec: number | null;
  createdAt: string;
  isMine: boolean;
}

function toDto(video: VideoItem, artist: ArtistItem | undefined, user?: AuthUser | null): VideoDto {
  return {
    youtubeId: video.youtubeId,
    songTitle: video.songTitle,
    artist: { id: video.artistId, name: artist?.name ?? '' },
    instruments: video.instruments,
    status: video.status,
    durationSec: video.ytDurationSec ?? null,
    createdAt: video.createdAt,
    isMine: !!user && video.createdBy === user.sub,
  };
}

export async function getVideoItem(deps: Pick<DataDeps, 'db'>, youtubeId: string) {
  const res = await deps.db.doc.send(
    new GetCommand({ TableName: deps.db.table, Key: keys.video(youtubeId) }),
  );
  return res.Item as VideoItem | undefined;
}

export async function getArtistItem(deps: Deps, artistId: string) {
  const res = await deps.db.doc.send(
    new GetCommand({ TableName: deps.db.table, Key: keys.artist(artistId) }),
  );
  return res.Item as ArtistItem | undefined;
}

/** 正規化した名前から、既存のアーティストIDを引く（名前・別名の索引） */
async function findArtistIdsByNorms(
  deps: Pick<DataDeps, 'db'>,
  norms: string[],
): Promise<Map<string, string>> {
  const unique = [...new Set(norms.filter(Boolean))];
  const found = new Map<string, string>();
  if (unique.length === 0) return found;
  const res = await deps.db.doc.send(
    new BatchGetCommand({
      RequestItems: { [deps.db.table]: { Keys: unique.map((n) => keys.artistName(n)) } },
    }),
  );
  for (const item of res.Responses?.[deps.db.table] ?? []) {
    found.set(String(item.PK).slice('ARTISTNAME#'.length), String(item.artistId));
  }
  return found;
}

export async function getVideo(deps: Deps, youtubeId: string, user?: AuthUser | null) {
  const video = await getVideoItem(deps, youtubeId);
  if (!video) throw new HttpError('not_found', '動画が見つかりません');
  return toDto(video, await getArtistItem(deps, video.artistId), user);
}

/** 本人が登録した動画（新しい順）。非表示にされたものも含む */
export async function listUploads(deps: Deps, user: AuthUser) {
  const videos: VideoItem[] = [];
  let startKey: Record<string, unknown> | undefined;
  do {
    const res = await deps.db.doc.send(
      new QueryCommand({
        TableName: deps.db.table,
        IndexName: 'GSI1',
        KeyConditionExpression: 'GSI1PK = :pk',
        ExpressionAttributeValues: { ':pk': keys.creatorGsi(user.sub, '').GSI1PK },
        ScanIndexForward: false,
        ExclusiveStartKey: startKey,
      }),
    );
    videos.push(...((res.Items ?? []) as VideoItem[]));
    startKey = res.LastEvaluatedKey;
  } while (startKey);
  const artists = await getArtistItems(deps, [...new Set(videos.map((v) => v.artistId))]);
  return videos.map((v) => toDto(v, artists.get(v.artistId), user));
}

/** まとめて読む。同じ ID は1回だけ渡すこと */
export async function getArtistItems(deps: Deps, artistIds: string[]) {
  const artists = new Map<string, ArtistItem>();
  for (let i = 0; i < artistIds.length; i += 100) {
    const res = await deps.db.doc.send(
      new BatchGetCommand({
        RequestItems: {
          [deps.db.table]: { Keys: artistIds.slice(i, i + 100).map((id) => keys.artist(id)) },
        },
      }),
    );
    for (const a of (res.Responses?.[deps.db.table] ?? []) as ArtistItem[]) {
      artists.set(a.artistId, a);
    }
  }
  return artists;
}

async function fetchYouTube(deps: Deps, youtubeId: string) {
  const videos = await deps.youtube.getVideos([youtubeId]);
  return videos.get(youtubeId);
}

function assertRegistrable(video: YouTubeVideo | undefined): asserts video is YouTubeVideo {
  const reason = unavailableReason(video);
  if (reason) throw new HttpError('youtube_unavailable', UNAVAILABLE_MESSAGES[reason]);
}

// ---- URL から登録するときの下調べ（GET /youtube/videos/{id}） ----------------

export interface YouTubeLookup {
  youtubeId: string;
  ytTitle: string;
  ytChannel: string;
  durationSec: number | null;
  registrable: boolean;
  unavailableMessage: string | null;
  /** 登録済みなら、その動画 */
  registered: VideoDto | null;
  /** タイトルから推定した初期値。アーティストが既存なら artistId も入る */
  suggestion: (ParsedTitle & { artistId: string | null }) | null;
}

export async function lookupYouTube(deps: Deps, youtubeId: string, user: AuthUser) {
  const [yt, existing] = await Promise.all([
    fetchYouTube(deps, youtubeId),
    getVideoItem(deps, youtubeId),
  ]);
  const reason = unavailableReason(yt);
  const registered = existing
    ? toDto(existing, await getArtistItem(deps, existing.artistId), user)
    : null;

  const suggestion = yt ? await suggestFromTitle(deps, yt.title) : null;

  const lookup: YouTubeLookup = {
    youtubeId,
    ytTitle: yt?.title ?? '',
    ytChannel: yt?.channelTitle ?? '',
    durationSec: yt?.durationSec ?? null,
    registrable: reason === null && !existing,
    unavailableMessage: reason ? UNAVAILABLE_MESSAGES[reason] : null,
    registered,
    suggestion,
  };
  return lookup;
}

/**
 * タイトルから曲名・アーティスト・楽器を推定する。
 * 「A / B」はタイトルだけでは順番が決まらないので、既存のアーティストに当たる側をアーティストにする
 */
export async function suggestFromTitle(
  deps: Pick<DataDeps, 'db'>,
  title: string,
  options: Pick<ParseTitleOptions, 'slashOrder' | 'hyphenOrder'> = {},
): Promise<YouTubeLookup['suggestion']> {
  const parsed = parseTitle(title, options);
  if (!parsed) return null;
  const songNorm = normalize(parsed.songTitle);
  const artistNorm = normalize(parsed.artistName);
  const known = await findArtistIdsByNorms(deps, [songNorm, artistNorm]);
  if (!known.has(artistNorm) && known.has(songNorm)) {
    return {
      songTitle: parsed.artistName,
      artistName: parsed.songTitle,
      instruments: parsed.instruments,
      artistId: known.get(songNorm)!,
    };
  }
  return { ...parsed, artistId: known.get(artistNorm) ?? null };
}

// ---- アーティストの解決 -------------------------------------------------------

interface ResolvedArtist {
  artistId: string;
  /** 新しく作る場合の書き込み */
  writes: TransactItem[];
  /** 既存の場合の存在確認 */
  check: TransactItem | null;
}

async function resolveArtist(
  deps: Pick<DataDeps, 'db' | 'newId'>,
  ref: CreateVideoInput['artist'],
  now: string,
): Promise<ResolvedArtist> {
  const table = deps.db.table;
  if ('id' in ref) {
    return {
      artistId: ref.id,
      writes: [],
      check: {
        ConditionCheck: {
          TableName: table,
          Key: keys.artist(ref.id),
          ConditionExpression: 'attribute_exists(PK)',
        },
      },
    };
  }

  const nameNorm = normalize(ref.name);
  if (!nameNorm) throw new HttpError('validation', 'アーティスト名を入力してください');
  const existing = await findArtistIdsByNorms(deps, [nameNorm]);
  const existingId = existing.get(nameNorm);
  if (existingId) {
    return { artistId: existingId, writes: [], check: null };
  }

  const artistId = deps.newId();
  const aliasNorms = [...new Set((ref.aliases ?? []).map(normalize))].filter(
    (n) => n && n !== nameNorm,
  );
  const artist: ArtistItem = {
    ...keys.artist(artistId),
    SK: 'META',
    artistId,
    name: ref.name,
    kana: ref.kana || undefined,
    aliases: ref.aliases?.length ? ref.aliases : undefined,
    nameNorm,
    createdAt: now,
  };
  return {
    artistId,
    check: null,
    writes: [
      {
        Put: { TableName: table, Item: artist, ConditionExpression: 'attribute_not_exists(PK)' },
      },
      ...[nameNorm, ...aliasNorms].map((norm): TransactItem => ({
        Put: {
          TableName: table,
          Item: { ...keys.artistName(norm), artistId },
          ConditionExpression: 'attribute_not_exists(PK)',
        },
      })),
    ],
  };
}

// ---- 登録 ---------------------------------------------------------------------

export async function createVideo(deps: Deps, input: CreateVideoInput, user: AuthUser) {
  const yt = await fetchYouTube(deps, input.youtubeId);
  assertRegistrable(yt);
  await insertVideo(deps, input, yt, user.sub);
  return getVideo(deps, input.youtubeId, user);
}

/**
 * 動画を書き込む（利用者の登録と、チャンネルからの取り込みで共通）。
 * 登録できるかは呼ぶ側で確かめておく。すでにあれば conflict
 */
export async function insertVideo(
  deps: Pick<DataDeps, 'db' | 'now' | 'newId'>,
  input: CreateVideoInput,
  yt: YouTubeVideo,
  createdBy: string,
) {
  const now = deps.now().toISOString();
  const artist = await resolveArtist(deps, input.artist, now);
  const video: VideoItem = {
    ...keys.video(input.youtubeId),
    SK: 'META',
    youtubeId: input.youtubeId,
    songTitle: input.songTitle,
    songTitleNorm: normalize(input.songTitle),
    artistId: artist.artistId,
    instruments: sortInstruments(input.instruments),
    status: 'active',
    ytTitle: yt.title,
    ytChannel: yt.channelTitle,
    ytDurationSec: yt.durationSec ?? undefined,
    ytFetchedAt: now,
    createdBy,
    createdAt: now,
    updatedAt: now,
    ...keys.creatorGsi(createdBy, now),
  };
  const table = deps.db.table;
  const items: TransactItem[] = [
    { Put: { TableName: table, Item: video, ConditionExpression: 'attribute_not_exists(PK)' } },
    {
      Put: {
        TableName: table,
        Item: { ...keys.videoStats(input.youtubeId), favoriteCount: 0 },
        ConditionExpression: 'attribute_not_exists(PK)',
      },
    },
    ...artist.writes,
    ...(artist.check ? [artist.check] : []),
  ];

  try {
    await deps.db.doc.send(new TransactWriteCommand({ TransactItems: items }));
  } catch (err) {
    const failed = failedConditionIndexes(err);
    if (!failed) throw err;
    if (failed.includes(0) || failed.includes(1)) {
      throw new HttpError('conflict', 'この動画はすでに登録されています');
    }
    if (artist.check && failed.includes(items.length - 1)) {
      throw new HttpError('validation', 'アーティストが見つかりません');
    }
    throw new HttpError('conflict', 'アーティスト名か別名が、他のアーティストと重複しています');
  }
}

// ---- 編集・楽器の追加 ---------------------------------------------------------

export async function updateVideo(
  deps: Deps,
  youtubeId: string,
  input: AdminUpdateVideoInput,
  user: AuthUser,
) {
  if (input.status !== undefined && !user.isAdmin) {
    throw new HttpError('not_found', '動画が見つかりません');
  }
  const video = await getVideoItem(deps, youtubeId);
  // 他人の動画は存在を明かさない
  if (!video || (video.createdBy !== user.sub && !user.isAdmin)) {
    throw new HttpError('not_found', '動画が見つかりません');
  }
  const now = deps.now().toISOString();
  const artist = input.artist ? await resolveArtist(deps, input.artist, now) : null;

  const names: Record<string, string> = { '#updatedAt': 'updatedAt' };
  const values: Record<string, unknown> = { ':now': now, ':prev': video.updatedAt };
  const sets = ['#updatedAt = :now'];
  if (input.songTitle !== undefined) {
    names['#songTitle'] = 'songTitle';
    names['#songTitleNorm'] = 'songTitleNorm';
    values[':songTitle'] = input.songTitle;
    values[':songTitleNorm'] = normalize(input.songTitle);
    sets.push('#songTitle = :songTitle', '#songTitleNorm = :songTitleNorm');
  }
  if (input.instruments !== undefined) {
    names['#instruments'] = 'instruments';
    values[':instruments'] = sortInstruments(input.instruments);
    sets.push('#instruments = :instruments');
  }
  if (input.status !== undefined) {
    names['#status'] = 'status';
    values[':status'] = input.status;
    sets.push('#status = :status');
  }
  if (artist) {
    names['#artistId'] = 'artistId';
    values[':artistId'] = artist.artistId;
    sets.push('#artistId = :artistId');
  }

  const table = deps.db.table;
  const items: TransactItem[] = [
    {
      Update: {
        TableName: table,
        Key: keys.video(youtubeId),
        UpdateExpression: `SET ${sets.join(', ')}`,
        // 読んでから書くまでに他の更新があれば失敗させる
        ConditionExpression: '#updatedAt = :prev',
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: values,
      },
    },
    ...(artist?.writes ?? []),
    ...(artist?.check ? [artist.check] : []),
  ];
  try {
    await deps.db.doc.send(new TransactWriteCommand({ TransactItems: items }));
  } catch (err) {
    const failed = failedConditionIndexes(err);
    if (!failed) throw err;
    if (failed.includes(0)) {
      throw new HttpError('conflict', '他の人が同時に編集しました。もう一度お試しください');
    }
    if (artist?.check) throw new HttpError('validation', 'アーティストが見つかりません');
    throw new HttpError('conflict', 'アーティスト名か別名が、他のアーティストと重複しています');
  }
  return getVideo(deps, youtubeId, user);
}

/** まだない楽器だけを足す（ログインしていれば誰でも） */
export async function addInstruments(
  deps: Deps,
  youtubeId: string,
  instruments: Instrument[],
  user: AuthUser,
) {
  const video = await getVideoItem(deps, youtubeId);
  if (!video || video.status !== 'active') throw new HttpError('not_found', '動画が見つかりません');
  const merged = sortInstruments([...video.instruments, ...instruments]);
  if (merged.length === video.instruments.length) return getVideo(deps, youtubeId, user);

  try {
    await deps.db.doc.send(
      new UpdateCommand({
        TableName: deps.db.table,
        Key: keys.video(youtubeId),
        UpdateExpression: 'SET instruments = :merged, updatedAt = :now',
        ConditionExpression: 'updatedAt = :prev',
        ExpressionAttributeValues: {
          ':merged': merged,
          ':now': deps.now().toISOString(),
          ':prev': video.updatedAt,
        },
      }),
    );
  } catch (err) {
    if (isConditionalCheckFailed(err)) {
      throw new HttpError('conflict', '他の人が同時に編集しました。もう一度お試しください');
    }
    throw err;
  }
  return getVideo(deps, youtubeId, user);
}

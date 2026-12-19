import { BatchGetCommand, GetCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import type { TransactWriteCommandInput } from '@aws-sdk/lib-dynamodb';
import {
  PLAYLIST_ITEM_LIMIT,
  PLAYLIST_LIMIT,
  type Instrument,
  type PlaylistVisibility,
} from '@tabtube/shared';
import { generateKeyBetween } from 'fractional-indexing';
import type { AuthUser } from '../auth';
import { failedConditionIndexes } from '../db/errors';
import { keys } from '../db/keys';
import { batchWriteAll, queryAll } from '../db/query';
import type { Deps } from '../deps';
import { HttpError } from '../errors';
import { getArtistItems, type VideoItem } from './library';

type TransactItem = NonNullable<TransactWriteCommandInput['TransactItems']>[number];

interface PlaylistMeta {
  PK: string;
  SK: 'META';
  playlistId: string;
  ownerSub: string;
  name: string;
  visibility: PlaylistVisibility;
  createdAt: string;
  updatedAt: string;
}

/** 本人の一覧用（USER#{sub} / PL#{id}） */
interface PlaylistEntry {
  PK: string;
  SK: string;
  playlistId: string;
  name: string;
  visibility: PlaylistVisibility;
  itemCount: number;
  firstYoutubeId?: string;
  createdAt: string;
  updatedAt: string;
}

interface PlaylistItemRow {
  PK: string;
  SK: string;
  itemId: string;
  youtubeId: string;
  instrument: Instrument;
  pos: string;
}

const NOT_FOUND = () => new HttpError('not_found', 'プレイリストが見つかりません');
const byPos = (a: { pos: string }, b: { pos: string }) =>
  a.pos < b.pos ? -1 : a.pos > b.pos ? 1 : 0;

async function getMeta(deps: Deps, playlistId: string) {
  const res = await deps.db.doc.send(
    new GetCommand({ TableName: deps.db.table, Key: keys.playlist(playlistId) }),
  );
  return res.Item as PlaylistMeta | undefined;
}

/** 本人のものでなければ 404（他人のリストの存在を明かさない） */
async function getOwnMeta(deps: Deps, user: AuthUser, playlistId: string) {
  const meta = await getMeta(deps, playlistId);
  if (!meta || meta.ownerSub !== user.sub) throw NOT_FOUND();
  return meta;
}

async function listItems(deps: Deps, playlistId: string) {
  return (await queryAll<PlaylistItemRow>(deps.db, `PL#${playlistId}`, 'ITEM#')).sort(byPos);
}

const entryDto = (e: PlaylistEntry) => ({
  id: e.playlistId,
  name: e.name,
  visibility: e.visibility,
  itemCount: e.itemCount,
  firstYoutubeId: e.firstYoutubeId ?? null,
  createdAt: e.createdAt,
  updatedAt: e.updatedAt,
});

// ---- 一覧・作成 ---------------------------------------------------------------

export async function listMyPlaylists(deps: Deps, user: AuthUser) {
  const entries = await queryAll<PlaylistEntry>(deps.db, keys.user(user.sub), 'PL#');
  return entries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map(entryDto);
}

/** その動画が入っていれば、そのリストの曲の ID。「プレイリストに追加」のチェックに使う */
export async function findVideoInPlaylists(deps: Deps, user: AuthUser, youtubeId: string) {
  const entries = await queryAll<PlaylistEntry>(deps.db, keys.user(user.sub), 'PL#');
  const found = await Promise.all(
    entries.map(async ({ playlistId }) => {
      const item = (await listItems(deps, playlistId)).find((i) => i.youtubeId === youtubeId);
      return item ? [{ playlistId, itemId: item.itemId }] : [];
    }),
  );
  return found.flat();
}

async function assertUnderLimit(deps: Deps, user: AuthUser) {
  const entries = await queryAll(deps.db, keys.user(user.sub), 'PL#');
  if (entries.length >= PLAYLIST_LIMIT) {
    throw new HttpError('limit_reached', `プレイリストは${PLAYLIST_LIMIT}個まで作れます`);
  }
}

function createWrites(
  deps: Deps,
  user: AuthUser,
  playlistId: string,
  input: { name: string; visibility: PlaylistVisibility },
  items: { youtubeId: string; instrument: Instrument; pos: string }[],
) {
  const now = deps.now().toISOString();
  const meta: PlaylistMeta = {
    ...keys.playlist(playlistId),
    SK: 'META',
    playlistId,
    ownerSub: user.sub,
    name: input.name,
    visibility: input.visibility,
    createdAt: now,
    updatedAt: now,
  };
  const entry: PlaylistEntry = {
    ...keys.playlistEntry(user.sub, playlistId),
    playlistId,
    name: input.name,
    visibility: input.visibility,
    itemCount: items.length,
    firstYoutubeId: items[0]?.youtubeId,
    createdAt: now,
    updatedAt: now,
  };
  return { meta, entry };
}

export async function createPlaylist(
  deps: Deps,
  user: AuthUser,
  input: { name: string; visibility: PlaylistVisibility },
) {
  await assertUnderLimit(deps, user);
  const playlistId = deps.newId();
  const { meta, entry } = createWrites(deps, user, playlistId, input, []);
  await deps.db.doc.send(
    new TransactWriteCommand({
      TransactItems: [
        {
          Put: {
            TableName: deps.db.table,
            Item: meta,
            ConditionExpression: 'attribute_not_exists(PK)',
          },
        },
        { Put: { TableName: deps.db.table, Item: entry } },
      ],
    }),
  );
  return entryDto(entry);
}

// ---- 取得（認証は任意） -------------------------------------------------------

export async function getPlaylist(deps: Deps, user: AuthUser | null, playlistId: string) {
  const meta = await getMeta(deps, playlistId);
  const isOwner = !!user && meta?.ownerSub === user.sub;
  if (!meta || (!isOwner && meta.visibility !== 'link')) throw NOT_FOUND();

  const items = await listItems(deps, playlistId);
  const videos = await batchGetVideos(deps, [...new Set(items.map((i) => i.youtubeId))]);
  return {
    id: meta.playlistId,
    name: meta.name,
    visibility: meta.visibility,
    isOwner,
    updatedAt: meta.updatedAt,
    items: items.map((i) => ({
      itemId: i.itemId,
      youtubeId: i.youtubeId,
      instrument: i.instrument,
      pos: i.pos,
      // 動画が削除・非表示になっていれば null（画面で「再生できません」を出す）
      video: videos.get(i.youtubeId) ?? null,
    })),
  };
}

async function batchGetVideos(deps: Deps, youtubeIds: string[]) {
  const result = new Map<
    string,
    { songTitle: string; artist: { id: string; name: string }; durationSec: number | null }
  >();
  const videos: VideoItem[] = [];
  for (let i = 0; i < youtubeIds.length; i += 100) {
    const chunk = youtubeIds.slice(i, i + 100);
    const res = await deps.db.doc.send(
      new BatchGetCommand({
        RequestItems: { [deps.db.table]: { Keys: chunk.map((id) => keys.video(id)) } },
      }),
    );
    videos.push(...((res.Responses?.[deps.db.table] ?? []) as VideoItem[]));
  }
  const active = videos.filter((v) => v.status === 'active');
  const artistIds = [...new Set(active.map((v) => v.artistId))];
  const artists = await getArtistItems(deps, artistIds);
  for (const v of active) {
    result.set(v.youtubeId, {
      songTitle: v.songTitle,
      artist: { id: v.artistId, name: artists.get(v.artistId)?.name ?? '' },
      durationSec: v.ytDurationSec ?? null,
    });
  }
  return result;
}

// ---- 名前・公開状態の変更、削除 -----------------------------------------------

export async function updatePlaylist(
  deps: Deps,
  user: AuthUser,
  playlistId: string,
  input: { name?: string; visibility?: PlaylistVisibility },
) {
  await getOwnMeta(deps, user, playlistId);
  const names: Record<string, string> = {};
  const values: Record<string, unknown> = { ':now': deps.now().toISOString() };
  const sets = ['updatedAt = :now'];
  for (const field of ['name', 'visibility'] as const) {
    if (input[field] === undefined) continue;
    names[`#${field}`] = field;
    values[`:${field}`] = input[field];
    sets.push(`#${field} = :${field}`);
  }
  const UpdateExpression = `SET ${sets.join(', ')}`;
  await deps.db.doc.send(
    new TransactWriteCommand({
      TransactItems: [
        {
          Update: {
            TableName: deps.db.table,
            Key: keys.playlist(playlistId),
            UpdateExpression,
            ConditionExpression: 'ownerSub = :owner',
            ExpressionAttributeNames: names,
            ExpressionAttributeValues: { ...values, ':owner': user.sub },
          },
        },
        {
          Update: {
            TableName: deps.db.table,
            Key: keys.playlistEntry(user.sub, playlistId),
            UpdateExpression,
            ConditionExpression: 'attribute_exists(PK)',
            ExpressionAttributeNames: names,
            ExpressionAttributeValues: values,
          },
        },
      ],
    }),
  );
  return getPlaylist(deps, user, playlistId);
}

export async function deletePlaylist(deps: Deps, user: AuthUser, playlistId: string) {
  await getOwnMeta(deps, user, playlistId);
  const items = await listItems(deps, playlistId);
  await batchWriteAll(deps.db, [
    ...items.map((i) => ({ DeleteRequest: { Key: { PK: i.PK, SK: i.SK } } })),
    { DeleteRequest: { Key: keys.playlistEntry(user.sub, playlistId) } },
    { DeleteRequest: { Key: keys.playlist(playlistId) } },
  ]);
}

// ---- 曲の追加・変更・削除 -----------------------------------------------------

/** 一覧用の項目（曲数・先頭の動画・更新日時）を今の曲に合わせる */
function syncEntry(
  deps: Deps,
  user: AuthUser,
  playlistId: string,
  items: { youtubeId: string }[],
  now: string,
): TransactItem[] {
  const first = items[0]?.youtubeId;
  return [
    {
      Update: {
        TableName: deps.db.table,
        Key: keys.playlistEntry(user.sub, playlistId),
        UpdateExpression: first
          ? 'SET itemCount = :count, firstYoutubeId = :first, updatedAt = :now'
          : 'SET itemCount = :count, updatedAt = :now REMOVE firstYoutubeId',
        ConditionExpression: 'attribute_exists(PK)',
        ExpressionAttributeValues: {
          ':count': items.length,
          ':now': now,
          ...(first ? { ':first': first } : {}),
        },
      },
    },
    {
      Update: {
        TableName: deps.db.table,
        Key: keys.playlist(playlistId),
        UpdateExpression: 'SET updatedAt = :now',
        ConditionExpression: 'ownerSub = :owner',
        ExpressionAttributeValues: { ':now': now, ':owner': user.sub },
      },
    },
  ];
}

export async function addItem(
  deps: Deps,
  user: AuthUser,
  playlistId: string,
  input: { youtubeId: string; instrument: Instrument },
) {
  await getOwnMeta(deps, user, playlistId);
  const items = await listItems(deps, playlistId);
  // D-09：1つのプレイリストに同じ動画は1回まで
  if (items.some((i) => i.youtubeId === input.youtubeId)) {
    throw new HttpError('conflict', 'この動画はすでにプレイリストに入っています');
  }
  if (items.length >= PLAYLIST_ITEM_LIMIT) {
    throw new HttpError(
      'limit_reached',
      `プレイリストに入れられるのは${PLAYLIST_ITEM_LIMIT}曲までです`,
    );
  }
  const itemId = deps.newId();
  const row: PlaylistItemRow = {
    ...keys.playlistItem(playlistId, itemId),
    itemId,
    youtubeId: input.youtubeId,
    instrument: input.instrument,
    pos: generateKeyBetween(items.at(-1)?.pos ?? null, null),
  };
  const now = deps.now().toISOString();
  try {
    await deps.db.doc.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            ConditionCheck: {
              TableName: deps.db.table,
              Key: keys.video(input.youtubeId),
              ConditionExpression: 'attribute_exists(PK)',
            },
          },
          { Put: { TableName: deps.db.table, Item: row } },
          ...syncEntry(deps, user, playlistId, [...items, row], now),
        ],
      }),
    );
  } catch (err) {
    const failed = failedConditionIndexes(err);
    if (failed?.includes(0)) throw new HttpError('not_found', '動画が見つかりません');
    if (failed) throw NOT_FOUND();
    throw err;
  }
  return { itemId, youtubeId: row.youtubeId, instrument: row.instrument, pos: row.pos };
}

export async function updateItem(
  deps: Deps,
  user: AuthUser,
  playlistId: string,
  itemId: string,
  input: { pos?: string; instrument?: Instrument },
) {
  await getOwnMeta(deps, user, playlistId);
  const items = await listItems(deps, playlistId);
  const current = items.find((i) => i.itemId === itemId);
  if (!current) throw new HttpError('not_found', '曲が見つかりません');
  const next = { ...current, ...input };
  const reordered = items.map((i) => (i.itemId === itemId ? next : i)).sort(byPos);
  const now = deps.now().toISOString();
  await deps.db.doc.send(
    new TransactWriteCommand({
      TransactItems: [
        {
          Update: {
            TableName: deps.db.table,
            Key: keys.playlistItem(playlistId, itemId),
            UpdateExpression: 'SET pos = :pos, instrument = :instrument',
            ConditionExpression: 'attribute_exists(PK)',
            ExpressionAttributeValues: { ':pos': next.pos, ':instrument': next.instrument },
          },
        },
        ...syncEntry(deps, user, playlistId, reordered, now),
      ],
    }),
  );
  return { itemId, youtubeId: next.youtubeId, instrument: next.instrument, pos: next.pos };
}

export async function deleteItem(deps: Deps, user: AuthUser, playlistId: string, itemId: string) {
  await getOwnMeta(deps, user, playlistId);
  const items = await listItems(deps, playlistId);
  if (!items.some((i) => i.itemId === itemId)) return;
  const remaining = items.filter((i) => i.itemId !== itemId);
  await deps.db.doc.send(
    new TransactWriteCommand({
      TransactItems: [
        { Delete: { TableName: deps.db.table, Key: keys.playlistItem(playlistId, itemId) } },
        ...syncEntry(deps, user, playlistId, remaining, deps.now().toISOString()),
      ],
    }),
  );
}

// ---- 共有リストのコピー -------------------------------------------------------

export async function copyPlaylist(deps: Deps, user: AuthUser, playlistId: string) {
  const meta = await getMeta(deps, playlistId);
  if (!meta || (meta.ownerSub !== user.sub && meta.visibility !== 'link')) throw NOT_FOUND();
  await assertUnderLimit(deps, user);

  const items = await listItems(deps, playlistId);
  const newId = deps.newId();
  const copied = items.map((i) => ({
    itemId: deps.newId(),
    youtubeId: i.youtubeId,
    instrument: i.instrument,
    pos: i.pos,
  }));
  const { meta: newMeta, entry } = createWrites(
    deps,
    user,
    newId,
    { name: meta.name, visibility: 'private' },
    copied,
  );
  await batchWriteAll(deps.db, [
    { PutRequest: { Item: newMeta as unknown as Record<string, unknown> } },
    { PutRequest: { Item: entry as unknown as Record<string, unknown> } },
    ...copied.map((c) => ({
      PutRequest: { Item: { ...keys.playlistItem(newId, c.itemId), ...c } },
    })),
  ]);
  return entryDto(entry);
}

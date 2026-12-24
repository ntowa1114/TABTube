import { DeleteCommand, PutCommand, QueryCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import {
  sortInstruments,
  type AddChannelInput,
  type Instrument,
  type UpdateChannelInput,
} from '@tabtube/shared';
import { isConditionalCheckFailed } from '../db/errors';
import { keys } from '../db/keys';
import { queryAll } from '../db/query';
import type { DataDeps } from '../deps';
import { HttpError } from '../errors';

/** 取り込むチャンネル（11-backend-spec §3） */
export interface ChannelItem {
  PK: string;
  SK: 'META';
  channelId: string;
  title: string;
  uploadsPlaylistId: string;
  slashOrder: 'song-artist' | 'artist-song';
  defaultInstruments: Instrument[];
  tabOnly: boolean;
  enabled: boolean;
  /** 昔の動画を最後のページまで読み終えたか */
  backfilled: boolean;
  /** ここまでの公開日時の動画は読んだ（次はこれより新しいものだけを見る） */
  seenUntil?: string;
  lastCheckedAt?: string;
  createdAt: string;
  updatedAt: string;
  GSI1PK: string;
  GSI1SK: string;
}

/** 取り込み待ちの動画 */
export interface QueueItem {
  PK: string;
  SK: string;
  youtubeId: string;
  channelId: string;
  title: string;
  publishedAt: string;
}

export type ReviewReason = 'parse_failed' | 'no_instrument' | 'short' | 'conflict';

/** 自動では登録しなかった動画（管理者が確かめる） */
export interface ReviewItem {
  PK: string;
  SK: string;
  youtubeId: string;
  channelId: string;
  channelTitle: string;
  ytTitle: string;
  reason: ReviewReason;
  createdAt: string;
}

const CHANNEL_ID_RE = /^UC[A-Za-z0-9_-]{22}$/;

/** @ハンドル、チャンネルの URL、チャンネルID を見分ける。わからなければ null */
export function parseChannelRef(text: string): { id: string } | { handle: string } | null {
  const value = text.trim();
  if (CHANNEL_ID_RE.test(value)) return { id: value };
  const channelUrl = value.match(/youtube\.com\/channel\/(UC[A-Za-z0-9_-]{22})(?:[/?#]|$)/);
  if (channelUrl) return { id: channelUrl[1]! };
  const handleUrl = value.match(/youtube\.com\/@([^/?#\s]+)/);
  if (handleUrl) return { handle: decodeURIComponent(handleUrl[1]!) };
  const handle = value.match(/^@([^\s/?#@]{3,100})$/u);
  if (handle) return { handle: handle[1]! };
  return null;
}

export function toChannelDto(item: ChannelItem, queued: number) {
  return {
    channelId: item.channelId,
    title: item.title,
    slashOrder: item.slashOrder,
    defaultInstruments: item.defaultInstruments,
    tabOnly: item.tabOnly,
    enabled: item.enabled,
    backfilled: item.backfilled,
    lastCheckedAt: item.lastCheckedAt ?? null,
    queued,
  };
}

/** 登録済みのチャンネル（GSI1 の CHANNELS。Scan しない） */
export async function listChannelItems(deps: Pick<DataDeps, 'db'>): Promise<ChannelItem[]> {
  const items: ChannelItem[] = [];
  let startKey: Record<string, unknown> | undefined;
  do {
    const res = await deps.db.doc.send(
      new QueryCommand({
        TableName: deps.db.table,
        IndexName: 'GSI1',
        KeyConditionExpression: 'GSI1PK = :pk',
        ExpressionAttributeValues: { ':pk': keys.channelsGsi },
        ExclusiveStartKey: startKey,
      }),
    );
    items.push(...((res.Items ?? []) as ChannelItem[]));
    startKey = res.LastEvaluatedKey;
  } while (startKey);
  return items;
}

/** 取り込み待ちの件数（項目は小さい（約200バイト）ので、1万件でも約250 RCU） */
export async function countQueue(deps: Pick<DataDeps, 'db'>, channelId: string) {
  let count = 0;
  let startKey: Record<string, unknown> | undefined;
  do {
    const res = await deps.db.doc.send(
      new QueryCommand({
        TableName: deps.db.table,
        KeyConditionExpression: 'PK = :pk',
        ExpressionAttributeValues: { ':pk': keys.ingestQueuePk(channelId) },
        Select: 'COUNT',
        ExclusiveStartKey: startKey,
      }),
    );
    count += res.Count ?? 0;
    startKey = res.LastEvaluatedKey;
  } while (startKey);
  return count;
}

export async function listChannels(deps: DataDeps) {
  const channels = await listChannelItems(deps);
  const counts = await Promise.all(channels.map((c) => countQueue(deps, c.channelId)));
  return channels
    .map((c, i) => toChannelDto(c, counts[i]!))
    .sort((a, b) => a.title.localeCompare(b.title, 'ja'));
}

/** チャンネルを足す（channels.list 1ユニット）。次の取り込みで昔の動画から読み始める */
export async function addChannel(deps: DataDeps, input: AddChannelInput) {
  const ref = parseChannelRef(input.channel);
  if (!ref) {
    throw new HttpError(
      'validation',
      '@ハンドル、チャンネルの URL、チャンネルIDのどれかを入力してください',
    );
  }
  const found = await deps.youtube.getChannel(ref);
  if (!found) throw new HttpError('not_found', 'チャンネルが見つかりません');

  const now = deps.now().toISOString();
  const item: ChannelItem = {
    ...keys.channel(found.id),
    SK: 'META',
    channelId: found.id,
    title: found.title,
    uploadsPlaylistId: found.uploadsPlaylistId,
    slashOrder: input.slashOrder,
    defaultInstruments: sortInstruments(input.defaultInstruments),
    tabOnly: input.tabOnly,
    enabled: true,
    backfilled: false,
    createdAt: now,
    updatedAt: now,
    GSI1PK: keys.channelsGsi,
    GSI1SK: found.id,
  };
  try {
    await deps.db.doc.send(
      new PutCommand({
        TableName: deps.db.table,
        Item: item,
        ConditionExpression: 'attribute_not_exists(PK)',
      }),
    );
  } catch (err) {
    if (isConditionalCheckFailed(err)) {
      throw new HttpError('conflict', 'このチャンネルはすでに登録されています');
    }
    throw err;
  }
  return toChannelDto(item, 0);
}

export async function updateChannel(deps: DataDeps, channelId: string, input: UpdateChannelInput) {
  const names: Record<string, string> = { '#updatedAt': 'updatedAt' };
  const values: Record<string, unknown> = { ':now': deps.now().toISOString() };
  const sets = ['#updatedAt = :now'];
  const fields = {
    ...input,
    ...(input.defaultInstruments && {
      defaultInstruments: sortInstruments(input.defaultInstruments),
    }),
  };
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) continue;
    names[`#${key}`] = key;
    values[`:${key}`] = value;
    sets.push(`#${key} = :${key}`);
  }
  try {
    const res = await deps.db.doc.send(
      new UpdateCommand({
        TableName: deps.db.table,
        Key: keys.channel(channelId),
        UpdateExpression: `SET ${sets.join(', ')}`,
        ConditionExpression: 'attribute_exists(PK)',
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: values,
        ReturnValues: 'ALL_NEW',
      }),
    );
    return toChannelDto(res.Attributes as ChannelItem, await countQueue(deps, channelId));
  } catch (err) {
    if (isConditionalCheckFailed(err))
      throw new HttpError('not_found', 'チャンネルが見つかりません');
    throw err;
  }
}

// ---- 要確認 -------------------------------------------------------------------

export async function listReview(deps: Pick<DataDeps, 'db'>) {
  const items = await queryAll<ReviewItem>(deps.db, keys.ingestReviewPk, '');
  return items
    .map((r) => ({
      youtubeId: r.youtubeId,
      channelId: r.channelId,
      channelTitle: r.channelTitle,
      ytTitle: r.ytTitle,
      reason: r.reason,
      createdAt: r.createdAt,
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** 確かめ終わったものを消す（登録は Web の URL からの登録で行う） */
export async function deleteReview(deps: Pick<DataDeps, 'db'>, youtubeId: string) {
  await deps.db.doc.send(
    new DeleteCommand({ TableName: deps.db.table, Key: keys.ingestReview(youtubeId) }),
  );
}

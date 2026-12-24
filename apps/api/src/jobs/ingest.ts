import {
  BatchGetCommand,
  type BatchGetCommandOutput,
  DeleteCommand,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { isTabTitle, normalize, type CreateVideoInput } from '@tabtube/shared';
import { keys } from '../db/keys';
import { batchWriteAll } from '../db/query';
import type { DataDeps } from '../deps';
import { HttpError } from '../errors';
import {
  countQueue,
  listChannelItems,
  type ChannelItem,
  type QueueItem,
  type ReviewItem,
  type ReviewReason,
} from '../services/channels';
import { getVideoItem, insertVideo, suggestFromTitle } from '../services/library';
import { unavailableReason, YouTubeApiError, type YouTubeVideo } from '../youtube/client';
import { arrange, roundRobin, type Last } from './ingest-order';

/** 動画を登録した人として残す値（移行分の 'migration' と同じ扱い） */
export const INGEST_CREATOR = 'ingest';
/** これ以下の長さはショートとみなし、要確認に回す */
const SHORT_MAX_SEC = 60;
/** 3分までのショートもあるので、タイトルの #shorts でも見分ける */
const SHORTS_TAG_RE = /#shorts?\b/i;
/**
 * 1本の登録で書く量の見積もり（書き込みユニット）。
 * 動画・集計・新しいアーティストと名前の索引（トランザクションなので2倍）、GSI、待ち行列の削除
 */
const WRITE_UNITS_PER_VIDEO = 10;

export interface IngestOptions {
  /** 1回で登録する最大の本数 */
  limit: number;
  /** 書き込みの速さの上限（prod のテーブルの上限は毎秒50。A-15） */
  writeUnitsPerSecond?: number;
  /** この時刻（ミリ秒）を過ぎたら登録をやめて状態を保存する（Lambda の時間切れ対策） */
  deadline?: number;
  /** テスト用 */
  sleep?: (ms: number) => Promise<void>;
  clock?: () => number;
}

export interface IngestResult {
  channels: number;
  /** 新しく待ち行列に入れた本数 */
  discovered: number;
  registered: number;
  /** 要確認に回した本数 */
  review: number;
  /** 登録済み・見られないので捨てた本数 */
  dropped: number;
  /** 同じチャンネルが続くなどで次回に回した本数 */
  deferred: number;
  /** 待ち行列に残っている本数 */
  remaining: number;
  /** playlistItems.list と videos.list はどちらも1回1ユニット */
  unitsUsed: number;
  errors: { channelId: string; message: string }[];
}

interface Candidate {
  queue: QueueItem;
  channel: ChannelItem;
  channelId: string;
  artistNorm: string;
  yt: YouTubeVideo;
  input: CreateVideoInput;
}

/**
 * チャンネルの新しい動画を見つけて待ち行列に入れ、そこから少しずつ登録する（11-backend-spec §7）。
 * 同じチャンネル（なるべく同じアーティストも）が続かないように、チャンネルを順番に回して並べる
 */
export async function runIngest(deps: DataDeps, options: IngestOptions): Promise<IngestResult> {
  const sleep = options.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const clock = options.clock ?? Date.now;
  const pace = createPacer(options.writeUnitsPerSecond, sleep, clock);
  const result: IngestResult = {
    channels: 0,
    discovered: 0,
    registered: 0,
    review: 0,
    dropped: 0,
    deferred: 0,
    remaining: 0,
    unitsUsed: 0,
    errors: [],
  };

  const channels = (await listChannelItems(deps)).filter((c) => c.enabled);
  result.channels = channels.length;

  for (const channel of channels) {
    try {
      result.discovered += await discover(deps, channel, result, pace);
    } catch (err) {
      // 上限を使い切ったら、今日はこれ以上呼ばない
      if (err instanceof YouTubeApiError && err.reason === 'quotaExceeded') throw err;
      result.errors.push({ channelId: channel.channelId, message: (err as Error).message });
    }
  }

  const state = await getState(deps);
  let last: Last = { channelId: state.lastChannelId, artistNorm: state.lastArtistNorm };
  try {
    if (options.limit > 0) {
      last = await register(deps, channels, last, options, result, pace, clock);
    }
  } finally {
    await putState(deps, last);
    const counts = await Promise.all(channels.map((c) => countQueue(deps, c.channelId)));
    result.remaining = counts.reduce((a, b) => a + b, 0);
  }
  return result;
}

/** 書き込みの速さを抑える。書く前に、その量（書き込みユニット）を渡して待つ */
type Pacer = (units: number) => Promise<void>;

function createPacer(
  unitsPerSecond: number | undefined,
  sleep: (ms: number) => Promise<void>,
  clock: () => number,
): Pacer {
  if (!unitsPerSecond || !Number.isFinite(unitsPerSecond)) return async () => {};
  let nextAt = clock();
  return async (units) => {
    const wait = nextAt - clock();
    if (wait > 0) await sleep(wait);
    nextAt = Math.max(nextAt, clock()) + (1000 * units) / unitsPerSecond;
  };
}

// ---- 見つける -----------------------------------------------------------------

/**
 * アップロード一覧を新しい順に読む。初回は最後のページまで、2回目からは前回読んだところまで。
 * 登録済みの動画は入れない
 */
async function discover(deps: DataDeps, channel: ChannelItem, result: IngestResult, pace: Pacer) {
  const found = new Map<string, { youtubeId: string; title: string; publishedAt: string }>();
  let seenUntil = channel.seenUntil ?? '';
  let pageToken: string | undefined;
  do {
    const page = await deps.youtube.listPlaylistItems(channel.uploadsPlaylistId, pageToken);
    result.unitsUsed++;
    let reachedSeen = false;
    for (const item of page.items) {
      if (item.publishedAt > seenUntil) seenUntil = item.publishedAt;
      if (channel.backfilled && channel.seenUntil && item.publishedAt <= channel.seenUntil) {
        reachedSeen = true;
        continue;
      }
      if (channel.tabOnly && !isTabTitle(item.title)) continue;
      found.set(item.youtubeId, item);
    }
    pageToken = reachedSeen ? undefined : (page.nextPageToken ?? undefined);
  } while (pageToken);

  const registered = await existingVideoIds(deps, [...found.keys()]);
  const items: QueueItem[] = [...found.values()]
    .filter((v) => !registered.has(v.youtubeId))
    .map((v) => ({
      ...keys.ingestQueue(channel.channelId, v.publishedAt, v.youtubeId),
      youtubeId: v.youtubeId,
      channelId: channel.channelId,
      title: v.title,
      publishedAt: v.publishedAt,
    }));
  // 1項目は1ユニット（200バイトほど）。初回は数百件になるので、25件ずつ速さを抑えて書く
  for (let i = 0; i < items.length; i += 25) {
    const chunk = items.slice(i, i + 25);
    await pace(chunk.length);
    await batchWriteAll(
      deps.db,
      chunk.map((item) => ({ PutRequest: { Item: { ...item } } })),
    );
  }

  await deps.db.doc.send(
    new UpdateCommand({
      TableName: deps.db.table,
      Key: keys.channel(channel.channelId),
      UpdateExpression:
        'SET backfilled = :true, lastCheckedAt = :now' + (seenUntil ? ', seenUntil = :seen' : ''),
      ConditionExpression: 'attribute_exists(PK)',
      ExpressionAttributeValues: {
        ':true': true,
        ':now': deps.now().toISOString(),
        ...(seenUntil && { ':seen': seenUntil }),
      },
    }),
  );
  return items.length;
}

/** 登録済みの動画ID（キーだけを BatchGet。100件で約50 RCU） */
async function existingVideoIds(deps: DataDeps, ids: string[]) {
  const found = new Set<string>();
  for (let i = 0; i < ids.length; i += 100) {
    let pending: Record<string, unknown>[] | undefined = ids
      .slice(i, i + 100)
      .map((id) => keys.video(id));
    for (let attempt = 0; pending && pending.length > 0; attempt++) {
      if (attempt > 5) throw new Error('BatchGet が終わりませんでした');
      const res: BatchGetCommandOutput = await deps.db.doc.send(
        new BatchGetCommand({
          RequestItems: {
            [deps.db.table]: { Keys: pending, ProjectionExpression: 'youtubeId' },
          },
        }),
      );
      for (const item of res.Responses?.[deps.db.table] ?? []) found.add(String(item.youtubeId));
      pending = res.UnprocessedKeys?.[deps.db.table]?.Keys;
      if (pending?.length) await new Promise((r) => setTimeout(r, 50 * 2 ** attempt));
    }
  }
  return found;
}

// ---- 登録する -----------------------------------------------------------------

async function register(
  deps: DataDeps,
  channels: ChannelItem[],
  start: Last,
  options: IngestOptions,
  result: IngestResult,
  pace: Pacer,
  clock: () => number,
): Promise<Last> {
  // 捨てるもの・要確認があっても足りるように、少し多めに見る
  const perChannel = Math.ceil(options.limit * 1.5) + 10;
  const queues = new Map<string, QueueItem[]>();
  for (const channel of channels) {
    const res = await deps.db.doc.send(
      new QueryCommand({
        TableName: deps.db.table,
        KeyConditionExpression: 'PK = :pk',
        ExpressionAttributeValues: { ':pk': keys.ingestQueuePk(channel.channelId) },
        // 新しく上がった動画を先に（昔の動画は後から少しずつ）
        ScanIndexForward: false,
        Limit: perChannel,
      }),
    );
    const items = (res.Items ?? []) as QueueItem[];
    if (items.length > 0) queues.set(channel.channelId, items);
  }
  const byId = new Map(channels.map((c) => [c.channelId, c]));
  const order = roundRobin(queues, start.channelId, perChannel);

  // videos.list で登録できるかを確かめ、タイトルを解析する
  const ready: Candidate[] = [];
  for (let i = 0; i < order.length; i += 50) {
    const chunk = order.slice(i, i + 50);
    const videos = await deps.youtube.getVideos(chunk.map((q) => q.youtubeId));
    result.unitsUsed++;
    for (const queue of chunk) {
      const channel = byId.get(queue.channelId)!;
      const yt = videos.get(queue.youtubeId);
      if (unavailableReason(yt) !== null || !yt) {
        await pace(1);
        await removeQueue(deps, queue);
        result.dropped++;
        continue;
      }
      if (
        SHORTS_TAG_RE.test(yt.title) ||
        (yt.durationSec !== null && yt.durationSec <= SHORT_MAX_SEC)
      ) {
        await toReview(deps, queue, channel, yt, 'short', result, pace);
        continue;
      }
      // チャンネルの順番の設定は「A / B」と「A - B」の両方に使う（1つのチャンネルは同じ書き方をする）
      const suggestion = await suggestFromTitle(deps, yt.title, {
        slashOrder: channel.slashOrder,
        hyphenOrder: channel.slashOrder,
      });
      if (!suggestion) {
        await toReview(deps, queue, channel, yt, 'parse_failed', result, pace);
        continue;
      }
      const instruments = suggestion.instruments.length
        ? suggestion.instruments
        : channel.defaultInstruments;
      if (instruments.length === 0) {
        await toReview(deps, queue, channel, yt, 'no_instrument', result, pace);
        continue;
      }
      ready.push({
        queue,
        channel,
        channelId: queue.channelId,
        artistNorm: normalize(suggestion.artistName),
        yt,
        input: {
          youtubeId: queue.youtubeId,
          songTitle: suggestion.songTitle.slice(0, 100),
          artist: suggestion.artistId
            ? { id: suggestion.artistId }
            : { name: suggestion.artistName.slice(0, 100) },
          instruments,
        },
      });
    }
  }

  const { picked, deferred } = arrange(ready, start, options.limit);
  result.deferred = deferred.length;

  // 1本ずつ順に書く（createdAt がこの順になり、新着の並びになる）
  let last = start;
  for (const [index, c] of picked.entries()) {
    if (options.deadline !== undefined && clock() >= options.deadline) {
      result.deferred += picked.length - index;
      break;
    }
    await pace(WRITE_UNITS_PER_VIDEO);

    try {
      await insertVideo(deps, c.input, c.yt, INGEST_CREATOR);
      result.registered++;
      last = { channelId: c.channelId, artistNorm: c.artistNorm };
      await removeQueue(deps, c.queue);
    } catch (err) {
      if (!(err instanceof HttpError)) throw err;
      // 誰かが先に登録した
      if (await getVideoItem(deps, c.queue.youtubeId)) {
        await removeQueue(deps, c.queue);
        result.dropped++;
      } else {
        await toReview(deps, c.queue, c.channel, c.yt, 'conflict', result, pace);
      }
    }
  }
  return last;
}

async function removeQueue(deps: DataDeps, queue: QueueItem) {
  await deps.db.doc.send(
    new DeleteCommand({ TableName: deps.db.table, Key: { PK: queue.PK, SK: queue.SK } }),
  );
}

async function toReview(
  deps: DataDeps,
  queue: QueueItem,
  channel: ChannelItem,
  yt: YouTubeVideo,
  reason: ReviewReason,
  result: IngestResult,
  pace: Pacer,
) {
  // 要確認の追加と待ち行列の削除で2ユニット
  await pace(2);
  const item: ReviewItem = {
    ...keys.ingestReview(queue.youtubeId),
    youtubeId: queue.youtubeId,
    channelId: channel.channelId,
    channelTitle: channel.title,
    ytTitle: yt.title,
    reason,
    createdAt: deps.now().toISOString(),
  };
  await deps.db.doc.send(new PutCommand({ TableName: deps.db.table, Item: item }));
  await removeQueue(deps, queue);
  result.review++;
}

// ---- 状態 ---------------------------------------------------------------------

async function getState(deps: DataDeps) {
  const res = await deps.db.doc.send(
    new GetCommand({ TableName: deps.db.table, Key: keys.ingestState }),
  );
  return {
    lastChannelId: (res.Item?.lastChannelId as string | undefined) ?? null,
    lastArtistNorm: (res.Item?.lastArtistNorm as string | undefined) ?? null,
  };
}

async function putState(deps: DataDeps, last: Last) {
  await deps.db.doc.send(
    new PutCommand({
      TableName: deps.db.table,
      Item: {
        ...keys.ingestState,
        lastChannelId: last.channelId ?? undefined,
        lastArtistNorm: last.artistNorm ?? undefined,
        lastRunAt: deps.now().toISOString(),
      },
    }),
  );
}

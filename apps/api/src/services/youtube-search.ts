import { BatchGetCommand, GetCommand, PutCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { normalize, YOUTUBE_SEARCH_CACHE_SEC, YOUTUBE_SEARCH_DAILY_LIMIT } from '@tabtube/shared';
import type { AuthUser } from '../auth';
import { isConditionalCheckFailed } from '../db/errors';
import { keys } from '../db/keys';
import type { Deps } from '../deps';
import { HttpError } from '../errors';
import { YouTubeApiError, type YouTubeSearchItem } from '../youtube/client';

/** 回数は日本時間の0時に戻る */
export function jstDate(now: Date): string {
  return new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
}

const epochSec = (d: Date) => Math.floor(d.getTime() / 1000);

export async function getQuota(deps: Deps, user: AuthUser) {
  const res = await deps.db.doc.send(
    new GetCommand({
      TableName: deps.db.table,
      Key: keys.searchQuota(user.sub, jstDate(deps.now())),
    }),
  );
  const used = Number(res.Item?.count ?? 0);
  return {
    remaining: Math.max(0, YOUTUBE_SEARCH_DAILY_LIMIT - used),
    limit: YOUTUBE_SEARCH_DAILY_LIMIT,
  };
}

/** 回数を1つ使う。上限なら 409。返り値は使った後の残り */
async function consumeQuota(deps: Deps, user: AuthUser): Promise<number> {
  const now = deps.now();
  try {
    const res = await deps.db.doc.send(
      new UpdateCommand({
        TableName: deps.db.table,
        Key: keys.searchQuota(user.sub, jstDate(now)),
        UpdateExpression: 'ADD #count :one SET #ttl = if_not_exists(#ttl, :ttl)',
        ConditionExpression: 'attribute_not_exists(#count) OR #count < :limit',
        ExpressionAttributeNames: { '#count': 'count', '#ttl': 'ttl' },
        ExpressionAttributeValues: {
          ':one': 1,
          ':limit': YOUTUBE_SEARCH_DAILY_LIMIT,
          ':ttl': epochSec(now) + 2 * 86400,
        },
        ReturnValues: 'UPDATED_NEW',
      }),
    );
    return YOUTUBE_SEARCH_DAILY_LIMIT - Number(res.Attributes?.count ?? 0);
  } catch (err) {
    if (isConditionalCheckFailed(err)) {
      throw new HttpError(
        'limit_reached',
        '今日のYouTube検索は上限に達しました。明日また使えます。URLを貼っての登録はできます',
      );
    }
    throw err;
  }
}

/** YouTube の呼び出しに失敗したら、使った回数を戻す */
async function refundQuota(deps: Deps, user: AuthUser) {
  await deps.db.doc
    .send(
      new UpdateCommand({
        TableName: deps.db.table,
        Key: keys.searchQuota(user.sub, jstDate(deps.now())),
        UpdateExpression: 'ADD #count :minus',
        ConditionExpression: '#count > :zero',
        ExpressionAttributeNames: { '#count': 'count' },
        ExpressionAttributeValues: { ':minus': -1, ':zero': 0 },
      }),
    )
    .catch(() => undefined);
}

interface CacheItem {
  items: YouTubeSearchItem[];
  cachedAt: string;
  ttl: number;
}

async function registeredIds(deps: Deps, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const res = await deps.db.doc.send(
    new BatchGetCommand({
      RequestItems: {
        [deps.db.table]: {
          Keys: ids.map((id) => keys.video(id)),
          ProjectionExpression: 'youtubeId',
        },
      },
    }),
  );
  return new Set(
    ((res.Responses?.[deps.db.table] ?? []) as { youtubeId: string }[]).map((v) => v.youtubeId),
  );
}

/**
 * YouTube を検索する。同じ検索語（正規化後）と TAB の有無なら、24時間はキャッシュを返す。
 * キャッシュから返すときは回数を使わない（YouTube のユニットも使わない）
 */
export async function searchYouTube(
  deps: Deps,
  user: AuthUser,
  input: { q: string; tab: '0' | '1' },
) {
  const norm = normalize(input.q);
  if (!norm) throw new HttpError('validation', '検索語を入力してください');
  const now = deps.now();
  const cacheKey = keys.youtubeSearch(norm, input.tab);

  const cached = (
    await deps.db.doc.send(new GetCommand({ TableName: deps.db.table, Key: cacheKey }))
  ).Item as CacheItem | undefined;

  let items: YouTubeSearchItem[];
  let remaining: number;
  let fromCache = false;
  // TTL の削除は遅れることがあるので、時刻でも確かめる
  if (cached && cached.ttl > epochSec(now)) {
    items = cached.items;
    remaining = (await getQuota(deps, user)).remaining;
    fromCache = true;
  } else {
    remaining = await consumeQuota(deps, user);
    const query = input.tab === '1' ? `${input.q.trim()} TAB` : input.q.trim();
    try {
      items = await deps.youtube.search(query);
    } catch (err) {
      await refundQuota(deps, user);
      if (err instanceof YouTubeApiError && err.status === 403) {
        throw new HttpError(
          'service_unavailable',
          'YouTube検索が混み合っています。時間をおいて試すか、URLを貼って登録してください',
        );
      }
      throw err;
    }
    await deps.db.doc.send(
      new PutCommand({
        TableName: deps.db.table,
        Item: {
          ...cacheKey,
          items,
          cachedAt: now.toISOString(),
          ttl: epochSec(now) + YOUTUBE_SEARCH_CACHE_SEC,
        } satisfies CacheItem & typeof cacheKey,
      }),
    );
  }

  const registered = await registeredIds(
    deps,
    items.map((i) => i.youtubeId),
  );
  return {
    items: items.map((i) => ({ ...i, registered: registered.has(i.youtubeId) })),
    fromCache,
    quota: { remaining, limit: YOUTUBE_SEARCH_DAILY_LIMIT },
  };
}

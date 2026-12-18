import {
  DeleteCommand,
  PutCommand,
  TransactWriteCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import {
  HISTORY_LIMIT,
  LOOP_LIMIT_PER_VIDEO,
  MIN_LOOP_LENGTH_SEC,
  type HistoryEntry,
  type Instrument,
} from '@tabtube/shared';
import { generateKeyBetween } from 'fractional-indexing';
import type { z } from 'zod';
import type { createLoopSchema, updateLoopSchema } from '@tabtube/shared';
import type { AuthUser } from '../auth';
import { failedConditionIndexes } from '../db/errors';
import { keys } from '../db/keys';
import { batchWriteAll, queryAll } from '../db/query';
import type { Deps } from '../deps';
import { HttpError } from '../errors';

// すべての関数は、トークンから取った user.sub だけをキーに使う（他人のデータには触れられない）

// ---- お気に入り ---------------------------------------------------------------

interface FavoriteItem {
  SK: string;
  youtubeId: string;
  createdAt: string;
}

export async function listFavorites(deps: Deps, user: AuthUser): Promise<string[]> {
  const items = await queryAll<FavoriteItem>(deps.db, keys.user(user.sub), 'FAV#');
  return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((i) => i.youtubeId);
}

/** 追加（冪等）。お気に入り数も同じトランザクションで +1 */
export async function addFavorite(deps: Deps, user: AuthUser, youtubeId: string) {
  try {
    await deps.db.doc.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Put: {
              TableName: deps.db.table,
              Item: {
                ...keys.favorite(user.sub, youtubeId),
                youtubeId,
                createdAt: deps.now().toISOString(),
              },
              ConditionExpression: 'attribute_not_exists(PK)',
            },
          },
          {
            Update: {
              TableName: deps.db.table,
              Key: keys.videoStats(youtubeId),
              UpdateExpression: 'ADD favoriteCount :one',
              // 登録されていない動画はお気に入りにできない
              ConditionExpression: 'attribute_exists(PK)',
              ExpressionAttributeValues: { ':one': 1 },
            },
          },
        ],
      }),
    );
  } catch (err) {
    const failed = failedConditionIndexes(err);
    if (!failed) throw err;
    if (failed.includes(0)) return; // すでにお気に入り
    throw new HttpError('not_found', '動画が見つかりません');
  }
}

/** 削除（冪等）。お気に入り数も -1 */
export async function removeFavorite(deps: Deps, user: AuthUser, youtubeId: string) {
  try {
    await deps.db.doc.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Delete: {
              TableName: deps.db.table,
              Key: keys.favorite(user.sub, youtubeId),
              ConditionExpression: 'attribute_exists(PK)',
            },
          },
          {
            Update: {
              TableName: deps.db.table,
              Key: keys.videoStats(youtubeId),
              UpdateExpression: 'ADD favoriteCount :minus',
              ConditionExpression: 'attribute_exists(PK) AND favoriteCount > :zero',
              ExpressionAttributeValues: { ':minus': -1, ':zero': 0 },
            },
          },
        ],
      }),
    );
  } catch (err) {
    const failed = failedConditionIndexes(err);
    if (!failed) throw err;
    if (failed.includes(0)) return; // もともとお気に入りでない
    // 動画が消えた・数が 0 のとき：お気に入りだけ消す
    await deps.db.doc.send(
      new DeleteCommand({ TableName: deps.db.table, Key: keys.favorite(user.sub, youtubeId) }),
    );
  }
}

/** お気に入り数を1減らす（0未満にはしない。動画がなければ何もしない） */
export async function decrementFavoriteCount(deps: Deps, youtubeId: string) {
  await deps.db.doc
    .send(
      new UpdateCommand({
        TableName: deps.db.table,
        Key: keys.videoStats(youtubeId),
        UpdateExpression: 'ADD favoriteCount :minus',
        ConditionExpression: 'attribute_exists(PK) AND favoriteCount > :zero',
        ExpressionAttributeValues: { ':minus': -1, ':zero': 0 },
      }),
    )
    .catch((err: unknown) => {
      if ((err as Error).name !== 'ConditionalCheckFailedException') throw err;
    });
}

// ---- 再生履歴 -----------------------------------------------------------------

interface HistoryItem {
  PK: string;
  SK: string;
  youtubeId: string;
  instrument: Instrument;
  openedAt: string;
  positionSec: number;
}

const toEntry = (i: HistoryItem): HistoryEntry => ({
  youtubeId: i.youtubeId,
  instrument: i.instrument,
  openedAt: i.openedAt,
  positionSec: i.positionSec,
});

async function loadHistory(deps: Deps, user: AuthUser): Promise<HistoryItem[]> {
  const items = await queryAll<HistoryItem>(deps.db, keys.user(user.sub), 'HIST#');
  return items.sort((a, b) => b.openedAt.localeCompare(a.openedAt));
}

/** 51件目以降（古いもの）を消す */
async function pruneHistory(deps: Deps, items: HistoryItem[]) {
  const extra = items.slice(HISTORY_LIMIT);
  if (extra.length === 0) return;
  await batchWriteAll(
    deps.db,
    extra.map((i) => ({ DeleteRequest: { Key: { PK: i.PK, SK: i.SK } } })),
  );
}

export async function listHistory(deps: Deps, user: AuthUser): Promise<HistoryEntry[]> {
  return (await loadHistory(deps, user)).slice(0, HISTORY_LIMIT).map(toEntry);
}

export async function putHistory(
  deps: Deps,
  user: AuthUser,
  youtubeId: string,
  input: { instrument: Instrument; positionSec: number },
) {
  const item: HistoryItem = {
    ...keys.history(user.sub, youtubeId),
    youtubeId,
    instrument: input.instrument,
    openedAt: deps.now().toISOString(),
    positionSec: input.positionSec,
  };
  await deps.db.doc.send(new PutCommand({ TableName: deps.db.table, Item: item }));
  await pruneHistory(deps, await loadHistory(deps, user));
  return toEntry(item);
}

/** 未ログイン時の localStorage の履歴を取り込む。同じ動画は新しい方を残す */
export async function importHistory(deps: Deps, user: AuthUser, entries: HistoryEntry[]) {
  const existing = new Map((await loadHistory(deps, user)).map((i) => [i.youtubeId, i]));
  const incoming = new Map<string, HistoryEntry>();
  for (const e of entries) {
    const prev = incoming.get(e.youtubeId);
    if (!prev || prev.openedAt < e.openedAt) incoming.set(e.youtubeId, e);
  }
  const toWrite = [...incoming.values()].filter((e) => {
    const cur = existing.get(e.youtubeId);
    return !cur || cur.openedAt < e.openedAt;
  });
  await batchWriteAll(
    deps.db,
    toWrite.map((e) => ({
      PutRequest: {
        Item: { ...keys.history(user.sub, e.youtubeId), ...toEntry(e as HistoryItem) },
      },
    })),
  );
  await pruneHistory(deps, await loadHistory(deps, user));
  return { imported: toWrite.length, history: await listHistory(deps, user) };
}

export async function deleteHistory(deps: Deps, user: AuthUser, youtubeId: string) {
  await deps.db.doc.send(
    new DeleteCommand({ TableName: deps.db.table, Key: keys.history(user.sub, youtubeId) }),
  );
}

export async function clearHistory(deps: Deps, user: AuthUser) {
  const items = await loadHistory(deps, user);
  await batchWriteAll(
    deps.db,
    items.map((i) => ({ DeleteRequest: { Key: { PK: i.PK, SK: i.SK } } })),
  );
}

// ---- 区間（A-Bループ） --------------------------------------------------------

interface LoopItem {
  PK: string;
  SK: string;
  loopId: string;
  youtubeId: string;
  name: string;
  startSec: number;
  endSec: number;
  memo: string;
  pos: string;
  createdAt: string;
  updatedAt: string;
}

export type LoopDto = Omit<LoopItem, 'PK' | 'SK'>;
const toLoop = ({ PK: _pk, SK: _sk, ...rest }: LoopItem): LoopDto => rest;
const byPos = (a: LoopItem, b: LoopItem) => (a.pos < b.pos ? -1 : a.pos > b.pos ? 1 : 0);

export async function listLoops(deps: Deps, user: AuthUser, youtubeId: string) {
  const items = await queryAll<LoopItem>(deps.db, keys.user(user.sub), `LOOP#${youtubeId}#`);
  return items.sort(byPos).map(toLoop);
}

export async function createLoop(
  deps: Deps,
  user: AuthUser,
  input: z.infer<typeof createLoopSchema>,
) {
  const existing = await queryAll<LoopItem>(
    deps.db,
    keys.user(user.sub),
    `LOOP#${input.youtubeId}#`,
  );
  if (existing.length >= LOOP_LIMIT_PER_VIDEO) {
    throw new HttpError('limit_reached', `区間は1つの動画につき${LOOP_LIMIT_PER_VIDEO}個までです`);
  }
  const last = existing.sort(byPos).at(-1);
  const loopId = deps.newId();
  const now = deps.now().toISOString();
  const item: LoopItem = {
    ...keys.loop(user.sub, input.youtubeId, loopId),
    loopId,
    youtubeId: input.youtubeId,
    name: input.name,
    startSec: input.startSec,
    endSec: input.endSec,
    memo: input.memo,
    pos: generateKeyBetween(last?.pos ?? null, null),
    createdAt: now,
    updatedAt: now,
  };
  await deps.db.doc.send(new PutCommand({ TableName: deps.db.table, Item: item }));
  return toLoop(item);
}

/** loopId だけで本人の区間を探す（キーに動画IDが入っているため） */
async function findLoop(deps: Deps, user: AuthUser, loopId: string): Promise<LoopItem> {
  const items = await queryAll<LoopItem>(deps.db, keys.user(user.sub), 'LOOP#');
  const found = items.find((i) => i.loopId === loopId);
  if (!found) throw new HttpError('not_found', '区間が見つかりません');
  return found;
}

export async function updateLoop(
  deps: Deps,
  user: AuthUser,
  loopId: string,
  input: z.infer<typeof updateLoopSchema>,
) {
  const current = await findLoop(deps, user, loopId);
  const next: LoopItem = { ...current, ...input, updatedAt: deps.now().toISOString() };
  if (next.endSec - next.startSec < MIN_LOOP_LENGTH_SEC - 1e-9) {
    throw new HttpError('validation', 'B点はA点より0.1秒以上後にしてください');
  }
  try {
    await deps.db.doc.send(
      new PutCommand({
        TableName: deps.db.table,
        Item: next,
        ConditionExpression: 'updatedAt = :prev',
        ExpressionAttributeValues: { ':prev': current.updatedAt },
      }),
    );
  } catch (err) {
    if ((err as Error).name === 'ConditionalCheckFailedException') {
      throw new HttpError('conflict', '別の画面で変更されました。もう一度お試しください');
    }
    throw err;
  }
  return toLoop(next);
}

export async function deleteLoop(deps: Deps, user: AuthUser, loopId: string) {
  const current = await findLoop(deps, user, loopId);
  await deps.db.doc.send(
    new DeleteCommand({ TableName: deps.db.table, Key: { PK: current.PK, SK: current.SK } }),
  );
}

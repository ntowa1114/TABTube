import { QueryCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import type { AuthUser } from '../auth';
import { keys } from '../db/keys';
import { batchWriteAll, queryAll } from '../db/query';
import type { Deps } from '../deps';
import { decrementFavoriteCount } from './user-data';

type Key = { PK: string; SK: string };

/**
 * アカウント削除（11-backend-spec §3）：
 * - `USER#{sub}` の全項目（お気に入り・履歴・区間・検索回数・プレイリストの一覧）
 * - 本人のプレイリストの本体と曲
 * - 本人が登録した動画は残し、`createdBy` を `deleted` にする（GSI1 からも外す）
 * - 最後に Cognito のユーザー
 */
export async function deleteAccount(deps: Deps, user: AuthUser) {
  const userItems = await queryAll<Key & { youtubeId?: string; playlistId?: string }>(
    deps.db,
    keys.user(user.sub),
    '',
  );

  // お気に入り数を戻す
  for (const fav of userItems.filter((i) => i.SK.startsWith('FAV#'))) {
    await decrementFavoriteCount(deps, fav.SK.slice('FAV#'.length));
  }

  // プレイリストの本体と曲
  const playlistIds = userItems.filter((i) => i.SK.startsWith('PL#')).map((i) => i.SK.slice(3));
  for (const id of playlistIds) {
    const rows = await queryAll<Key>(deps.db, `PL#${id}`, '');
    await batchWriteAll(
      deps.db,
      rows.map((r) => ({ DeleteRequest: { Key: { PK: r.PK, SK: r.SK } } })),
    );
  }

  await batchWriteAll(
    deps.db,
    userItems.map((i) => ({ DeleteRequest: { Key: { PK: i.PK, SK: i.SK } } })),
  );

  // 登録した動画
  let startKey: Record<string, unknown> | undefined;
  let anonymized = 0;
  do {
    const res = await deps.db.doc.send(
      new QueryCommand({
        TableName: deps.db.table,
        IndexName: 'GSI1',
        KeyConditionExpression: 'GSI1PK = :pk',
        ExpressionAttributeValues: { ':pk': `CREATOR#${user.sub}` },
        ExclusiveStartKey: startKey,
      }),
    );
    for (const item of (res.Items ?? []) as Key[]) {
      await deps.db.doc
        .send(
          new UpdateCommand({
            TableName: deps.db.table,
            Key: { PK: item.PK, SK: item.SK },
            UpdateExpression: 'SET createdBy = :deleted REMOVE GSI1PK, GSI1SK',
            ConditionExpression: 'createdBy = :sub',
            ExpressionAttributeValues: { ':deleted': 'deleted', ':sub': user.sub },
          }),
        )
        .catch((err: unknown) => {
          if ((err as Error).name !== 'ConditionalCheckFailedException') throw err;
        });
      anonymized++;
    }
    startKey = res.LastEvaluatedKey;
  } while (startKey);

  await deps.users.deleteUser(user);
  return { deletedItems: userItems.length, playlists: playlistIds.length, anonymized };
}

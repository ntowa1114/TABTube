import { GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import type { Settings } from '@tabtube/shared';
import type { AuthUser } from '../auth';
import { keys } from '../db/keys';
import type { Deps } from '../deps';

/** 本人の設定。まだ保存していなければ updatedAt は null */
export async function getSettings(
  deps: Deps,
  user: AuthUser,
): Promise<{ settings: Settings; updatedAt: string | null }> {
  const res = await deps.db.doc.send(
    new GetCommand({ TableName: deps.db.table, Key: keys.settings(user.sub) }),
  );
  const item = res.Item as { settings?: Settings; updatedAt?: string } | undefined;
  return { settings: item?.settings ?? {}, updatedAt: item?.updatedAt ?? null };
}

/** まるごと置き換える（端末の設定の写し） */
export async function putSettings(
  deps: Deps,
  user: AuthUser,
  settings: Settings,
): Promise<{ updatedAt: string }> {
  const updatedAt = deps.now().toISOString();
  await deps.db.doc.send(
    new PutCommand({
      TableName: deps.db.table,
      Item: { ...keys.settings(user.sub), settings, updatedAt },
    }),
  );
  return { updatedAt };
}

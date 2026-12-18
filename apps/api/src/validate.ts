import { zValidator } from '@hono/zod-validator';
import { youtubeIdSchema } from '@tabtube/shared';
import { z, type ZodType } from 'zod';
import { HttpError } from './errors';

function firstMessage(error: { issues: { path: PropertyKey[]; message: string }[] }): string {
  const issue = error.issues[0];
  if (!issue) return '入力内容が正しくありません';
  const where = issue.path.length ? `${issue.path.map(String).join('.')}: ` : '';
  return `${where}${issue.message}`;
}

/** 入力の検証。失敗したら 400（validation） */
export function body<T extends ZodType>(schema: T) {
  return zValidator('json', schema, (result) => {
    if (!result.success) throw new HttpError('validation', firstMessage(result.error));
  });
}

export function query<T extends ZodType>(schema: T) {
  return zValidator('query', schema, (result) => {
    if (!result.success) throw new HttpError('validation', firstMessage(result.error));
  });
}

/** :youtubeId を検証する（形式が違えば 404 にする） */
export const youtubeIdParam = zValidator(
  'param',
  z.object({ youtubeId: youtubeIdSchema }),
  (result) => {
    if (!result.success) throw new HttpError('not_found', '動画が見つかりません');
  },
);

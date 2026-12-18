import { apiErrorSchema, type ErrorCode } from '@tabtube/shared';
import { copy } from '../copy';

export class ApiRequestError extends Error {
  override readonly name = 'ApiRequestError';

  constructor(
    /** 通信そのものに失敗したときは 'network' */
    readonly code: ErrorCode | 'network',
    message: string,
    readonly status = 0,
  ) {
    super(message);
  }
}

function fallback(status: number): ApiRequestError {
  if (status === 401) return new ApiRequestError('unauthorized', copy.relogin.body, status);
  if (status === 404) return new ApiRequestError('not_found', copy.errors.notFound, status);
  return new ApiRequestError('internal', copy.errors.server, status);
}

/**
 * 失敗した応答をエラーに変える。
 * API Gateway の 401 と CloudFront の 404（本文が HTML になる。90 の A-12）は形式が違うので、
 * 読めなければステータスだけで決める。
 */
export async function toApiError(res: Response): Promise<ApiRequestError> {
  const parsed = apiErrorSchema.safeParse(await res.json().catch(() => null));
  if (!parsed.success) return fallback(res.status);
  return new ApiRequestError(parsed.data.error.code, parsed.data.error.message, res.status);
}

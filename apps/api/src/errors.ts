import type { ApiError, ErrorCode } from '@tabtube/shared';
import type { ContentfulStatusCode } from 'hono/utils/http-status';

const STATUS: Record<ErrorCode, ContentfulStatusCode> = {
  unauthorized: 401,
  not_found: 404,
  conflict: 409,
  limit_reached: 409,
  validation: 400,
  youtube_unavailable: 422,
  service_unavailable: 503,
  internal: 500,
};

/** ルートから throw すると、共通のエラーハンドラーが { error: { code, message } } で返す */
export class HttpError extends Error {
  readonly status: ContentfulStatusCode;

  constructor(
    readonly code: ErrorCode,
    message: string,
    status?: ContentfulStatusCode,
  ) {
    super(message);
    this.status = status ?? STATUS[code];
  }

  toBody(): ApiError {
    return { error: { code: this.code, message: this.message } };
  }
}

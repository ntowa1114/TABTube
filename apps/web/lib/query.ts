import { QueryClient } from '@tanstack/react-query';
import { ApiRequestError } from './api/errors';

/** 入力の誤りや権限の問題は、繰り返しても直らないのでやり直さない */
export function shouldRetry(failureCount: number, error: Error): boolean {
  if (failureCount >= 2) return false;
  if (!(error instanceof ApiRequestError)) return true;
  return error.code === 'network' || error.status >= 500;
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { staleTime: 60_000, retry: shouldRetry },
      mutations: { retry: false },
    },
  });
}

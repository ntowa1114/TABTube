import type { AppType } from '@tabtube/api';
import { hc, type ClientResponse } from 'hono/client';
import { copy } from '../copy';
import { getAccessToken } from '../auth/session';
import { ApiRequestError, toApiError } from './errors';

type Listener = () => void;
const unauthorizedListeners = new Set<Listener>();

/** トークンを取り直しても 401 だったときに呼ばれる（M-08 を出す） */
export function onUnauthorized(listener: Listener): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

async function send(input: RequestInfo | URL, init: RequestInit | undefined, token: string | null) {
  const headers = new Headers(init?.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  try {
    return await fetch(input, { ...init, headers });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new ApiRequestError('network', copy.errors.network);
  }
}

async function token(forceRefresh = false) {
  try {
    return await getAccessToken(forceRefresh);
  } catch {
    // 期限切れなら null が返る。例外になるのは、Cognito につながらないときだけ
    throw new ApiRequestError('network', copy.errors.network);
  }
}

/** アクセストークンを付けて呼ぶ。401 ならトークンを取り直して1回だけやり直す */
export async function authorizedFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const first = await token();
  const res = await send(input, init, first);
  if (res.status !== 401) return res;

  const second = first ? await token(true) : null;
  const retried = second ? await send(input, init, second) : res;
  if (retried.status === 401) for (const listener of unauthorizedListeners) listener();
  return retried;
}

/** 型付きの API クライアント（Hono RPC）。パスは AppType の basePath（/api/v1）から始まる */
export const api = hc<AppType>('/', { fetch: authorizedFetch }).api.v1;

/** 応答の中身を取り出す。失敗していれば ApiRequestError を投げる */
export async function unwrap<T>(request: Promise<ClientResponse<T, number, string>>): Promise<T> {
  const res = await request;
  if (!res.ok) throw await toApiError(res as unknown as Response);
  // 204 のほか、通報のように中身のない 201 もある
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

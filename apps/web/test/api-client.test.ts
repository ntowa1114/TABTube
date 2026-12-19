import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api, onUnauthorized, unwrap } from '@/lib/api/client';
import { getAccessToken } from '@/lib/auth/session';
import { shouldRetry } from '@/lib/query';
import { ApiRequestError } from '@/lib/api/errors';

vi.mock('@/lib/auth/session', () => ({ getAccessToken: vi.fn() }));

const fetchMock = vi.fn<typeof fetch>();
const json = (body: unknown, status = 200) => Response.json(body, { status });
const sentToken = (call: number) =>
  new Headers(fetchMock.mock.calls[call]?.[1]?.headers).get('authorization');

beforeEach(() => {
  fetchMock.mockReset();
  vi.mocked(getAccessToken).mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

describe('API クライアント', () => {
  it('同じドメインの /api/v1 を、アクセストークン付きで呼ぶ', async () => {
    vi.mocked(getAccessToken).mockResolvedValue('t1');
    fetchMock.mockResolvedValue(json({ sub: 'u', isAdmin: false }));
    expect(await unwrap(api.me.$get())).toEqual({ sub: 'u', isAdmin: false });
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/v1/me');
    expect(sentToken(0)).toBe('Bearer t1');
  });

  it('通報（201）のように中身のない成功も、失敗にしない', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 201 }));
    const args = { param: { youtubeId: 'x' }, json: { reason: 'other' as const } };
    expect(await unwrap(api.videos[':youtubeId'].reports.$post(args))).toBeUndefined();
  });

  it('401 ならトークンを取り直して1回だけやり直す', async () => {
    const expired = vi.fn();
    const off = onUnauthorized(expired);
    vi.mocked(getAccessToken).mockImplementation(async (force) => (force ? 'new' : 'old'));
    fetchMock.mockResolvedValueOnce(json({}, 401)).mockResolvedValueOnce(json({ items: [] }));
    expect(await unwrap(api.me.history.$get())).toEqual({ items: [] });
    expect([sentToken(0), sentToken(1)]).toEqual(['Bearer old', 'Bearer new']);
    expect(expired).not.toHaveBeenCalled();
    off();
  });

  it('取り直しても 401 なら知らせる', async () => {
    const expired = vi.fn();
    const off = onUnauthorized(expired);
    vi.mocked(getAccessToken).mockResolvedValue('t');
    fetchMock.mockImplementation(async () => json({ message: 'Unauthorized' }, 401));
    await expect(unwrap(api.me.$get())).rejects.toMatchObject({ code: 'unauthorized' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(expired).toHaveBeenCalledTimes(1);
    off();
  });

  it('CloudFront が 404 の本文を HTML に変えても not_found になる', async () => {
    vi.mocked(getAccessToken).mockResolvedValue(null);
    fetchMock.mockResolvedValue(new Response('<html></html>', { status: 404 }));
    await expect(unwrap(api.playlists[':id'].$get({ param: { id: 'x' } }))).rejects.toMatchObject({
      code: 'not_found',
      status: 404,
    });
    expect(sentToken(0)).toBeNull();
  });

  it('API のエラーの文言をそのまま使い、通信の失敗は network にする', async () => {
    vi.mocked(getAccessToken).mockResolvedValue('t');
    fetchMock.mockResolvedValueOnce(
      json({ error: { code: 'limit_reached', message: '上限です' } }, 409),
    );
    await expect(unwrap(api.me.playlists.$get())).rejects.toMatchObject({
      code: 'limit_reached',
      message: '上限です',
    });
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(unwrap(api.me.playlists.$get())).rejects.toMatchObject({ code: 'network' });
  });
});

describe('shouldRetry', () => {
  it('通信とサーバーの失敗だけをやり直す', () => {
    expect(shouldRetry(0, new ApiRequestError('network', ''))).toBe(true);
    expect(shouldRetry(0, new ApiRequestError('internal', '', 500))).toBe(true);
    expect(shouldRetry(0, new ApiRequestError('not_found', '', 404))).toBe(false);
    expect(shouldRetry(2, new ApiRequestError('network', ''))).toBe(false);
  });
});

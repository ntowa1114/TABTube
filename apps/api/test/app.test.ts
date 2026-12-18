import { describe, expect, it } from 'vitest';
import { createTestApp } from './helpers/app';

const { as } = createTestApp(null);

describe('GET /api/v1/health', () => {
  it('認証なしで返る', async () => {
    const res = await as(null).get('/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, stage: 'test' });
    expect(res.headers.get('cache-control')).toBe('no-store');
  });
});

describe('GET /api/v1/me', () => {
  it('ログインしていなければ 401', async () => {
    const res = await as(null).get('/me');
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: { code: 'unauthorized', message: 'ログインが必要です' },
    });
  });

  it('オーソライザーのクレームから sub を返す', async () => {
    const res = await as('user-1').get('/me');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ sub: 'user-1', isAdmin: false });
  });

  it('API Gateway が文字列で渡す cognito:groups から管理者を判定', async () => {
    const res = await as('user-1', { admin: true }).get('/me');
    expect(await res.json()).toEqual({ sub: 'user-1', isAdmin: true });
  });
});

it('不正なトークンは 401', async () => {
  const { app } = createTestApp(null);
  const res = await app.request('/api/v1/me', { headers: { Authorization: 'Bearer not-a-jwt' } });
  expect(res.status).toBe(401);
});

it('存在しないパスは 404 の形で返す', async () => {
  const res = await as(null).get('/nope');
  expect(res.status).toBe(404);
  expect(await res.json()).toMatchObject({ error: { code: 'not_found' } });
});

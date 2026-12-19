import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { usePendingAction, useRequireAuth } from '@/components/auth/AuthProvider';
import { Providers } from '@/components/Providers';
import { AppShell } from '@/components/shell/AppShell';
import { authorizedFetch } from '@/lib/api/client';
import { takePendingAction, takeReturnTo } from '@/lib/auth/pending-action';
import { getAccessToken, loadUser, startGoogleSignIn } from '@/lib/auth/session';

vi.mock('@/lib/auth/session', () => ({
  loadUser: vi.fn(),
  getAccessToken: vi.fn(),
  startGoogleSignIn: vi.fn(),
  startSignOut: vi.fn(),
}));
vi.mock('next/navigation', () => ({
  usePathname: () => window.location.pathname,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const youtubeId = 'dQw4w9WgXcQ';
const user = { sub: 'u1', name: 'テスト', isAdmin: false };
const saved = vi.fn();

function FavoriteButton() {
  const requireAuth = useRequireAuth();
  usePendingAction('toggleFavorite', (a) => saved(a.youtubeId));
  return (
    <button onClick={() => requireAuth({ type: 'toggleFavorite', youtubeId }) && saved(youtubeId)}>
      お気に入り
    </button>
  );
}

const renderApp = async () => {
  render(
    <Providers>
      <AppShell>
        <FavoriteButton />
      </AppShell>
    </Providers>,
  );
  await act(async () => {});
};

beforeEach(() => {
  saved.mockReset();
  vi.mocked(startGoogleSignIn).mockReset().mockResolvedValue(undefined);
  window.history.replaceState(null, '', '/search/?q=%E3%81%82');
});

describe('ログインの出し分け', () => {
  it('未ログイン：M-10 を開き、操作と戻り先を覚えてからログインへ進む', async () => {
    vi.mocked(loadUser).mockResolvedValue(null);
    await renderApp();
    await userEvent.click(screen.getByRole('button', { name: 'お気に入り' }));
    expect(saved).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog', {
      name: 'お気に入りに追加するにはログインしてください',
    });
    expect(dialog).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: 'Googleでログイン' }));
    expect(startGoogleSignIn).toHaveBeenCalledOnce();
    expect(takeReturnTo()).toBe('/search/?q=%E3%81%82');
    expect(takePendingAction('toggleFavorite')).toEqual({ type: 'toggleFavorite', youtubeId });
  });

  it('「あとで」と Esc で閉じられる', async () => {
    vi.mocked(loadUser).mockResolvedValue(null);
    await renderApp();
    for (const close of [
      () => userEvent.click(screen.getByRole('button', { name: 'あとで' })),
      () => userEvent.keyboard('{Escape}'),
    ]) {
      await userEvent.click(screen.getByRole('button', { name: 'お気に入り' }));
      screen.getByRole('button', { name: 'あとで' }).focus();
      await close();
      expect(screen.queryByRole('dialog')).toBeNull();
    }
  });

  it('ログインに進めなければ、その場で理由を出す', async () => {
    vi.mocked(loadUser).mockResolvedValue(null);
    vi.mocked(startGoogleSignIn).mockRejectedValue(new Error('x'));
    await renderApp();
    await userEvent.click(screen.getByRole('button', { name: 'お気に入り' }));
    await userEvent.click(screen.getByRole('button', { name: 'Googleでログイン' }));
    expect(screen.getByRole('alert').textContent).toContain('ログインできませんでした');
  });

  it('ログインから戻ったら、前の操作を1回だけ実行する', async () => {
    const { rememberLogin } = await import('@/lib/auth/pending-action');
    rememberLogin('/search/', { type: 'toggleFavorite', youtubeId });
    vi.mocked(loadUser).mockResolvedValue(user);
    await renderApp();
    expect(saved).toHaveBeenCalledExactlyOnceWith(youtubeId);
    await userEvent.click(screen.getByRole('button', { name: 'お気に入り' }));
    expect(saved).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('ナビの4つ目は、未ログインなら「ログイン」、ログイン中なら「マイページ」', async () => {
    vi.mocked(loadUser).mockResolvedValue(null);
    await renderApp();
    const login = screen.getAllByRole('link', { name: 'ログイン' });
    expect(login).toHaveLength(2); // サイドバーとタブバー（表示は画面幅で切り替わる）
    expect(login[0]?.getAttribute('href')).toMatch(/^\/me\/?$/);
    expect(screen.getAllByRole('link', { current: 'page' })[0]?.textContent).toBe('検索');

    cleanup();
    vi.mocked(loadUser).mockResolvedValue(user);
    await renderApp();
    expect(screen.queryByRole('link', { name: 'ログイン' })).toBeNull();
    expect(screen.getAllByRole('link', { name: 'マイページ' }).length).toBeGreaterThan(1);
  });
});

describe('M-08 再ログインのお願い', () => {
  const unauthorized = async () => {
    vi.mocked(getAccessToken).mockResolvedValue(null);
    vi.stubGlobal('fetch', async () => new Response(null, { status: 401 }));
    await act(async () => {
      await authorizedFetch('/api/v1/me');
    });
  };

  it('使っている途中で期限が切れたら出し、Esc では閉じない', async () => {
    vi.mocked(loadUser).mockResolvedValue(user);
    await renderApp();
    await unauthorized();
    screen.getByRole('button', { name: 'Googleでログインする' }).focus();
    await userEvent.keyboard('{Escape}');
    expect(screen.getByRole('dialog', { name: '再ログインのお願い' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '閉じる' })).toBeNull();
  });

  it('未ログインの 401 では出さない', async () => {
    vi.mocked(loadUser).mockResolvedValue(null);
    await renderApp();
    await unauthorized();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

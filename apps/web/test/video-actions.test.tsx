import type { VideoSummary } from '@tabtube/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/components/auth/AuthProvider';
import { ToastProvider } from '@/components/ui/Toast';
import { rememberLogin } from '@/lib/auth/pending-action';
import { loadUser } from '@/lib/auth/session';
import { createQueryClient } from '@/lib/query';
import { useVideoActions } from '@/lib/use-video-actions';

vi.mock('@/lib/auth/session', () => ({
  loadUser: vi.fn(),
  getAccessToken: async () => 't',
  startGoogleSignIn: vi.fn(),
  startSignOut: vi.fn(),
}));

const video = { youtubeId: 'dQw4w9WgXcQ' } as VideoSummary;
let failWrites = false;
const calls: string[] = [];

function Harness() {
  const { favoriteIds, actions } = useVideoActions();
  return (
    <button onClick={() => actions.onToggleFavorite(video)}>
      {favoriteIds.has(video.youtubeId) ? '追加済み' : '未追加'}
    </button>
  );
}
const renderHarness = () =>
  render(
    <QueryClientProvider client={createQueryClient()}>
      <ToastProvider>
        <AuthProvider>
          <Harness />
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );

beforeEach(() => {
  failWrites = false;
  calls.length = 0;
  vi.mocked(loadUser).mockResolvedValue({ sub: 'u', name: '', isAdmin: false });
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    calls.push(`${method} ${url}`);
    if (method === 'GET') return Response.json({ youtubeIds: [] });
    return new Response(null, { status: failWrites ? 500 : 204 });
  });
});

it('お気に入りはすぐに反映し、「元に戻す」で戻せる', async () => {
  renderHarness();
  await waitFor(() => expect(calls).toEqual(['GET /api/v1/me/favorites']));
  await userEvent.click(screen.getByText('未追加'));
  expect(await screen.findByText('追加済み')).toBeTruthy();
  expect(screen.getByText('お気に入りに追加しました')).toBeTruthy();
  await userEvent.click(screen.getByText('追加済み'));
  expect(await screen.findByText('未追加')).toBeTruthy();
  await userEvent.click(screen.getByText('元に戻す'));
  expect(await screen.findByText('追加済み')).toBeTruthy();
  await waitFor(() =>
    expect(calls.slice(1).map((c) => c.split(' ')[0])).toEqual(['PUT', 'DELETE', 'PUT']),
  );
});

it('保存に失敗したら元に戻して知らせる', async () => {
  failWrites = true;
  renderHarness();
  await waitFor(() => expect(calls).toHaveLength(1));
  await userEvent.click(screen.getByText('未追加'));
  expect(await screen.findByText('保存できませんでした')).toBeTruthy();
  expect(screen.getByText('未追加')).toBeTruthy();
});

it('ログインから戻ったら、押していたお気に入りを追加する', async () => {
  rememberLogin('/home/', { type: 'toggleFavorite', youtubeId: video.youtubeId });
  renderHarness();
  expect(await screen.findByText('お気に入りに追加しました')).toBeTruthy();
  expect(await screen.findByText('追加済み')).toBeTruthy();
  await waitFor(() => expect(calls).toContain(`PUT /api/v1/me/favorites/${video.youtubeId}`));
});

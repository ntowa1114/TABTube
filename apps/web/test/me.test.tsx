import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { PlaylistPage } from '@/app/playlist/PlaylistPage';
import { AuthProvider } from '@/components/auth/AuthProvider';
import { SessionEffects } from '@/components/shell/SessionEffects';
import { ToastProvider } from '@/components/ui/Toast';
import { VideoDialogs } from '@/components/videos/VideoDialogs';
import { addTargetOn, setAddTarget } from '@/lib/add-target';
import { loadUser } from '@/lib/auth/session';
import { leaveFlash } from '@/lib/flash';
import { formatWhen } from '@/lib/format';
import { readGuestHistory, writeGuestHistory } from '@/lib/history';
import { buildLibrary } from '@/lib/library';
import { createQueryClient } from '@/lib/query';
import { closeVideoDialog, openVideoDialog } from '@/lib/video-dialog';

vi.mock('next/navigation', () => ({
  usePathname: () => '/search/',
  useSearchParams: () => new URLSearchParams('id=L1'),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
vi.mock('@/lib/auth/session', () => ({
  loadUser: vi.fn(),
  getAccessToken: async () => 't',
  startGoogleSignIn: vi.fn(),
  startSignOut: vi.fn(),
}));

const ID = 'dQw4w9WgXcQ';
const entry = (id: string, name: string, itemCount: number) => ({
  id,
  name,
  itemCount,
  visibility: 'private',
  firstYoutubeId: null,
  createdAt: '',
  updatedAt: '',
});
type Reply = (body: unknown) => Response | undefined;
let replies: Record<string, Reply> = {};
const sent: string[] = [];

beforeEach(() => {
  act(closeVideoDialog);
  sent.length = 0;
  vi.mocked(loadUser).mockResolvedValue({ sub: 'u', name: '', isAdmin: false });
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${url.replace('/api/v1', '')}`;
    if (init?.method && init.method !== 'GET') sent.push(key);
    const body: unknown = init?.body ? JSON.parse(String(init.body)) : undefined;
    return (
      replies[key]?.(body) ??
      Response.json({ error: { code: 'not_found', message: 'ない' } }, { status: 404 })
    );
  });
});

function show(children: ReactNode) {
  const client = createQueryClient();
  client.setQueryData(
    ['library'],
    buildLibrary({ v: 1, generatedAt: '2026-01-01T00:00:00Z', artists: [], videos: [] }),
  );
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <AuthProvider>{children}</AuthProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

it('日時は、近いほど細かく出す', () => {
  const now = new Date(2026, 11, 20, 12, 0);
  const at = (...args: [number, number, number, number, number]) =>
    formatWhen(new Date(...args).toISOString(), now);
  expect(at(2026, 11, 20, 11, 59)).toBe('1分前');
  expect(at(2026, 11, 20, 10, 0)).toBe('2時間前');
  expect(at(2026, 11, 14, 10, 0)).toBe('12月14日');
  expect(at(2025, 11, 14, 10, 0)).toBe('2025年12月14日');
  expect(formatWhen(now.toISOString(), now)).toBe('たった今');
});

it('追加先のプレイリストは、検索とアーティストの画面だけで使う', () => {
  setAddTarget({ id: 'L1', name: '練習' });
  expect(addTargetOn('/search/')?.id).toBe('L1');
  expect(addTargetOn('/watch/')).toBeNull();
  setAddTarget(null);
  expect(addTargetOn('/search/')).toBeNull();
});

it('プレイリストの付け外しをその場で保存し、失敗したら戻す', async () => {
  replies = {
    'GET /me/playlists': () =>
      Response.json({ items: [entry('L1', '練習', 3), entry('L2', '満杯', 100)] }),
    [`GET /me/playlists/with/${ID}`]: () => Response.json({ items: [] }),
    'POST /playlists/L1/items': () => Response.json({ itemId: 'I1', pos: 'a0' }, { status: 201 }),
    'DELETE /playlists/L1/items/I1': () =>
      Response.json({ error: { code: 'internal', message: '失敗' } }, { status: 500 }),
  };
  show(<VideoDialogs />);
  act(() => openVideoDialog({ type: 'playlists', youtubeId: ID, instrument: 'guitar' }));
  const list = (await screen.findByLabelText(/練習/)) as HTMLInputElement;
  expect((screen.getByLabelText(/満杯/) as HTMLInputElement).disabled).toBe(true);
  await userEvent.click(list);
  expect(await screen.findByText('「練習」に追加しました')).toBeTruthy();
  expect(list.checked).toBe(true);
  expect(screen.getByText('4曲')).toBeTruthy();
  await userEvent.click(list);
  expect(await screen.findByText('失敗')).toBeTruthy();
  expect(sent).toEqual(['POST /playlists/L1/items', 'DELETE /playlists/L1/items/I1']);
});

it('通報は1回だけ。先に送っていたら送れない', async () => {
  replies = { [`GET /videos/${ID}/reports/mine`]: () => Response.json({ reported: true }) };
  show(<VideoDialogs />);
  act(() => openVideoDialog({ type: 'report', youtubeId: ID }));
  expect(await screen.findByText('この動画はすでに通報済みです')).toBeTruthy();
  expect((screen.getByText('送信する').closest('button') as HTMLButtonElement).disabled).toBe(true);
});

it('ログインすると端末の履歴を取り込んで消す。失敗したら残す', async () => {
  const item = { youtubeId: ID, instrument: 'guitar' as const, positionSec: 3 };
  writeGuestHistory({ ...item, openedAt: '2026-01-01T00:00:00Z' });
  leaveFlash('お知らせ');
  replies = {};
  show(<SessionEffects />);
  expect(await screen.findByText('お知らせ')).toBeTruthy();
  await waitFor(() => expect(sent).toEqual(['POST /me/history/import']));
  expect(readGuestHistory()).toHaveLength(1);
  replies = { 'POST /me/history/import': () => Response.json({ imported: 1, history: [] }) };
  await act(async () => {});
  show(<SessionEffects />);
  await waitFor(() => expect(readGuestHistory()).toHaveLength(0));
});

it('見られないプレイリストは、理由を区別せずに知らせる', async () => {
  replies = {};
  show(<PlaylistPage />);
  expect(await screen.findByText('このプレイリストは見られません')).toBeTruthy();
});

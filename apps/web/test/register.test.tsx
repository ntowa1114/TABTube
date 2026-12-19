import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/components/auth/AuthProvider';
import { ToastProvider } from '@/components/ui/Toast';
import { VideoDialogs } from '@/components/videos/VideoDialogs';
import { loadUser } from '@/lib/auth/session';
import { buildLibrary, type Library } from '@/lib/library';
import { createQueryClient } from '@/lib/query';
import {
  closeVideoDialog,
  openVideoDialog,
  readFormDraft,
  writeFormDraft,
} from '@/lib/video-dialog';

vi.mock('next/navigation', () => ({ usePathname: () => '/search/' }));
vi.mock('@/lib/auth/session', () => ({
  loadUser: vi.fn(),
  getAccessToken: async () => 't',
  startGoogleSignIn: vi.fn(),
  startSignOut: vi.fn(),
}));

const ID = 'dQw4w9WgXcQ';
const artistId = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
let client = createQueryClient();
let failPost = false;
const sent: unknown[] = [];

beforeEach(() => {
  act(closeVideoDialog);
  failPost = false;
  sent.length = 0;
  client = createQueryClient();
  client.setQueryData(
    ['library'],
    buildLibrary({
      v: 1,
      generatedAt: '2026-01-01T00:00:00Z',
      artists: [{ id: artistId, name: 'WANIMA', norm: 'wanima わにま' }],
      videos: [],
    }),
  );
  vi.mocked(loadUser).mockResolvedValue({ sub: 'u', name: '', isAdmin: false });
  vi.stubGlobal('fetch', async (_url: string, init?: RequestInit) => {
    if (init?.method !== 'POST') {
      return Response.json({
        youtubeId: ID,
        ytTitle: '【TAB譜】ともに/わにま',
        ytChannel: 'ch',
        durationSec: 60,
        registrable: true,
        unavailableMessage: null,
        registered: null,
        suggestion: {
          songTitle: 'ともに',
          artistName: 'だれか',
          artistId: null,
          instruments: ['guitar'],
        },
      });
    }
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    sent.push(body);
    if (failPost) {
      return Response.json({ error: { code: 'internal', message: '失敗' } }, { status: 500 });
    }
    return Response.json(
      {
        ...body,
        artist: { id: artistId, name: 'WANIMA' },
        status: 'active',
        durationSec: 60,
        createdAt: '2026-01-02T00:00:00Z',
        isMine: true,
      },
      { status: 201 },
    );
  });
});

const open = async () => {
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <AuthProvider>
          <VideoDialogs />
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
  act(() => openVideoDialog({ type: 'register', youtubeId: ID }));
  return screen.findByRole('combobox');
};

it('候補から既存のアーティストを選んで登録し、すぐにライブラリへ載せる', async () => {
  const artist = await open();
  expect(screen.getByText('新しいアーティスト')).toBeTruthy();
  expect(screen.getByLabelText('読み（任意）')).toBeTruthy();
  await userEvent.clear(artist);
  await userEvent.type(artist, 'わに{ArrowDown}{Enter}');
  expect((artist as HTMLInputElement).value).toBe('WANIMA');
  expect(screen.queryByLabelText('読み（任意）')).toBeNull();
  await userEvent.click(screen.getByLabelText('ベース'));
  await userEvent.click(screen.getByText('登録する'));
  expect(await screen.findByText('登録しました')).toBeTruthy();
  expect(sent).toEqual([
    {
      youtubeId: ID,
      songTitle: 'ともに',
      artist: { id: artistId },
      instruments: ['guitar', 'bass'],
    },
  ]);
  expect(client.getQueryData<Library>(['library'])?.videoById.has(ID)).toBe(true);
  expect(readFormDraft()).toBeNull();
});

it('足りない項目は送らずに知らせ、失敗しても入力を残す', async () => {
  failPost = true;
  await open();
  const song = screen.getByLabelText(/曲名/);
  await userEvent.clear(song);
  await userEvent.click(screen.getByText('登録する'));
  expect(screen.getByText('曲名を入力してください')).toBeTruthy();
  expect(sent).toEqual([]);
  await userEvent.type(song, '別の曲');
  await userEvent.click(screen.getByText('登録する'));
  expect(await screen.findByText('登録できませんでした')).toBeTruthy();
  expect(screen.getByText('もう一度試す')).toBeTruthy();
  expect((song as HTMLInputElement).value).toBe('別の曲');
});

it('再ログインで読み直しても、入力の途中から続けられる', async () => {
  writeFormDraft(
    { type: 'register', youtubeId: ID },
    {
      songTitle: '入力の途中',
      artist: { id: null, name: 'A' },
      kana: '',
      aliases: '',
      instruments: [],
    },
  );
  await open();
  await waitFor(() =>
    expect((screen.getByLabelText(/曲名/) as HTMLInputElement).value).toBe('入力の途中'),
  );
});

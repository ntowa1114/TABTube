import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { isAdmin } from '../src/auth';

vi.mock('../src/auth', () => ({ isAdmin: vi.fn(), getToken: async () => 't' }));

const artist = (id: string, name: string, kana = '') => ({
  id,
  name,
  kana,
  aliases: [],
  videoCount: 2,
});
const replies: Record<string, unknown> = {
  'GET /admin/reports': {
    items: [
      {
        youtubeId: 'v1',
        count: 2,
        reasons: { wrong_info: 2 },
        firstAt: '2026-12-15T09:20:00Z',
        lastAt: '2026-12-16T09:20:00Z',
        video: {
          songTitle: 'ともに',
          artist: { id: 'a1', name: 'WANIMA' },
          instruments: ['guitar'],
          status: 'active',
        },
        reports: [
          { reason: 'wrong_info', note: '曲名が逆です', createdAt: '2026-12-16T09:20:00Z' },
        ],
      },
    ],
  },
  'GET /admin/artists': { items: [artist('a1', 'WANIMA', 'わにま'), artist('a2', 'ワニマ2')] },
};
const sent: [string, unknown][] = [];
const loaded: string[] = [];

beforeEach(() => {
  sent.length = 0;
  loaded.length = 0;
  vi.mocked(isAdmin).mockResolvedValue(true);
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${url.replace('/api/v1', '')}`;
    if (key in replies) {
      loaded.push(key);
      return Response.json(replies[key]);
    }
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    sent.push([key, body]);
    return Response.json({ id: key.split('/').at(-1), ...body });
  });
});

const show = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <App />
    </QueryClientProvider>,
  );

it('管理者以外には 404 の見た目だけを出し、何も読みに行かない', async () => {
  vi.mocked(isAdmin).mockResolvedValue(false);
  const fetched = vi.spyOn(globalThis, 'fetch');
  show();
  expect(await screen.findByText('ページが見つかりません')).toBeTruthy();
  expect(screen.queryByText('管理')).toBeNull();
  expect(fetched).not.toHaveBeenCalled();
});

it('通報から非表示にすると、通報も閉じる', async () => {
  show();
  expect(await screen.findByText('曲名が逆です')).toBeTruthy();
  expect(screen.getByText(/曲名・アーティストが違う · 2件/)).toBeTruthy();
  await userEvent.click(screen.getByRole('button', { name: '非表示' }));
  await waitFor(() =>
    expect(sent).toEqual([
      ['PATCH /admin/videos/v1', { status: 'hidden' }],
      ['POST /admin/reports/v1/close', null],
    ]),
  );
});

it('削除は、確認してから送る', async () => {
  show();
  await userEvent.click(await screen.findByRole('button', { name: '削除' }));
  expect(sent).toEqual([]);
  await userEvent.click(screen.getByRole('button', { name: '削除する' }));
  await waitFor(() => expect(sent).toEqual([['DELETE /admin/videos/v1', null]]));
});

it('読みのないアーティストだけに絞って、読みを入れる', async () => {
  window.location.hash = '#artists';
  show();
  await userEvent.click(await screen.findByLabelText('読みがないものだけ'));
  expect(screen.queryByText('わにま')).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'ワニマ2を編集' }));
  await userEvent.type(screen.getByLabelText('読み'), 'わにまつー');
  await userEvent.click(screen.getByRole('button', { name: '保存' }));
  await waitFor(() =>
    expect(sent).toEqual([
      ['PATCH /admin/artists/a2', { name: 'ワニマ2', kana: 'わにまつー', aliases: [] }],
    ]),
  );
  // 保存した内容は、一覧を読み直さずに反映する
  await userEvent.click(screen.getByLabelText('読みがないものだけ'));
  expect(await screen.findByText('わにまつー')).toBeTruthy();
  expect(loaded.filter((k) => k === 'GET /admin/artists')).toHaveLength(1);
});

it('統合は、別の2組を選ぶまで押せない', async () => {
  window.location.hash = '#artists';
  show();
  const open = await screen.findByRole('button', { name: '統合する' });
  await waitFor(() => expect((open as HTMLButtonElement).disabled).toBe(false));
  await userEvent.click(open);
  const dialog = within(screen.getByRole('dialog'));
  const submit = dialog.getByRole('button', { name: '統合する' }) as HTMLButtonElement;
  await userEvent.type(dialog.getByLabelText('なくすほう'), 'ワニマ2');
  await userEvent.type(dialog.getByLabelText('残すほう'), 'ワニマ2');
  expect(submit.disabled).toBe(true);
  await userEvent.clear(dialog.getByLabelText('残すほう'));
  await userEvent.type(dialog.getByLabelText('残すほう'), 'wanima');
  await userEvent.click(submit);
  await waitFor(() =>
    expect(sent).toEqual([['POST /admin/artists/merge', { fromId: 'a2', intoId: 'a1' }]]),
  );
});

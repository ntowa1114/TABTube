import { addFavorite, expect, NEW_VIDEO, openPlayer, signIn, test, VIDEO } from './fixtures';

const URL = `https://youtu.be/${NEW_VIDEO}`;

test.beforeEach(({ page }) => signIn(page));

test('YouTubeのURLから動画を登録する', async ({ page, api }) => {
  api.on('GET /youtube/quota', () => ({ remaining: 7, limit: 10 }));
  api.on(`GET /youtube/videos/${NEW_VIDEO}`, () => ({
    youtubeId: NEW_VIDEO,
    ytTitle: '【TAB譜】新しい曲/新バンド【ギター】',
    ytChannel: 'チャンネル',
    durationSec: 100,
    registrable: true,
    unavailableMessage: null,
    registered: null,
    suggestion: {
      songTitle: '新しい曲',
      artistName: '新バンド',
      artistId: null,
      instruments: ['guitar'],
    },
  }));
  api.on('POST /videos', (body) => ({
    ...(body as object),
    artist: { id: '01ARZ3NDEKTSV4RRFFQ69G5FXX', name: '新バンド' },
    status: 'active',
    durationSec: 100,
    createdAt: new Date().toISOString(),
    isMine: true,
  }));

  await page.goto(`/search/?q=${encodeURIComponent(URL)}`);
  await page.getByRole('main').getByRole('button', { name: '動画を登録' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel(/曲名/)).toHaveValue('新しい曲');
  await dialog.getByRole('button', { name: '登録する', exact: true }).click();
  await expect(page.getByText('登録しました')).toBeVisible();
  expect(api.sent.find((s) => s.key === 'POST /videos')?.body).toMatchObject({
    youtubeId: NEW_VIDEO,
    songTitle: '新しい曲',
    artist: { name: '新バンド' },
    instruments: ['guitar'],
  });
});

test('お気に入りに追加する', async ({ page, api }) => {
  await addFavorite(page);
  await expect.poll(() => api.sent.map((s) => s.key)).toContain(`PUT /me/favorites/${VIDEO}`);
});

test('開いた動画を再生履歴に残す', async ({ page, api }) => {
  await openPlayer(page);
  await expect
    .poll(() => api.sent.map((s) => s.key).filter((k) => k.includes('/me/history')))
    .not.toEqual([]);
});

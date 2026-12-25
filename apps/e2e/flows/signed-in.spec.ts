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

test('上のバーから検索し、アカウントのメニューで移る', async ({ page, isMobile }) => {
  await page.goto('/home/');
  const header = page.getByRole('banner');
  await header.getByRole('button', { name: 'アカウントのメニュー' }).click();
  await page.getByRole('menuitem', { name: '設定' }).click();
  await expect(page).toHaveURL(/\/me\/settings\//);
  await expect(page.getByRole('heading', { level: 1, name: '設定' })).toBeVisible();

  const theme = () => page.evaluate(() => document.documentElement.dataset.theme);
  const before = await theme();
  await header.getByRole('button', { name: 'ライトとダークを切り替え' }).click();
  expect(await theme()).not.toBe(before);

  // スマホでは、下のメニューの「検索」を使う
  if (isMobile) return;
  await header.getByRole('searchbox').fill('ともに');
  await header.getByRole('searchbox').press('Enter');
  await expect(page).toHaveURL(/\/search\/\?q=/);
  await expect(page.getByRole('article')).toHaveCount(1);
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

test('設定で速度の選択肢を変えると、プレイヤーの −／＋ がそれに従う', async ({ page }) => {
  await page.goto('/me/settings/');
  const speeds = page.getByRole('region', { name: '速度の選択肢' });
  await expect(speeds.getByRole('listitem')).toHaveCount(9);
  await speeds.getByLabel('追加する速度').fill('3');
  await speeds.getByRole('button', { name: '追加' }).click();
  await expect(speeds.getByRole('alert')).toHaveText(
    '0.25〜2の間で、0.05刻みの数字を入れてください',
  );
  await speeds.getByLabel('追加する速度').fill('0.8');
  await speeds.getByRole('button', { name: '追加' }).click();
  await speeds.getByRole('button', { name: '0.85×を消す' }).click();
  await expect(speeds.getByRole('listitem')).toHaveText([
    '0.25×',
    '0.5×',
    '0.75×',
    '0.8×',
    '0.9×',
    '0.95×',
    '1×',
    '1.25×',
    '1.5×',
  ]);

  await openPlayer(page);
  const slower = page.getByRole('button', { name: '速度を下げる（[）' });
  for (const rate of [0.95, 0.9, 0.8]) {
    await slower.click();
    await expect
      .poll(() => page.evaluate(() => Reflect.get(window, 'fakeYouTube').getPlaybackRate()))
      .toBe(rate);
  }
});

test('ログイン中は、アカウントの設定を端末に写し、変えたらアカウントへ送る', async ({
  page,
  api,
}) => {
  api.on('GET /me/settings', () => ({
    settings: { 'tabtube.speeds.v1': '0.5,1' },
    updatedAt: '2026-12-22T00:00:00.000Z',
  }));
  api.on('PUT /me/settings', () => ({ updatedAt: '2026-12-22T00:00:01.000Z' }));
  await page.goto('/me/settings/');
  const speeds = page.getByRole('region', { name: '速度の選択肢' });
  await expect(speeds.getByRole('listitem')).toHaveText(['0.5×', '1×']);
  await speeds.getByLabel('追加する速度').fill('0.8');
  await speeds.getByRole('button', { name: '追加' }).click();
  await expect
    .poll(() => api.sent.filter((s) => s.key === 'PUT /me/settings').map((s) => s.body))
    .toContainEqual({ settings: { 'tabtube.speeds.v1': '0.5,0.8,1' } });
});

test('動画を開いていないプレイヤーに、最近練習した曲・お気に入り・プレイリストを出す', async ({
  page,
  api,
}) => {
  api.on('GET /me/history', () => ({
    items: [
      {
        youtubeId: 'e2evideo002',
        instrument: 'bass',
        openedAt: '2026-12-24T00:00:00.000Z',
        positionSec: 30,
      },
    ],
  }));
  api.on('GET /me/favorites', () => ({ youtubeIds: [VIDEO] }));
  api.on('GET /me/playlists', () => ({
    items: [
      {
        id: '01ARZ3NDEKTSV4RRFFQ69G5FPL',
        name: '練習リスト',
        visibility: 'private',
        itemCount: 2,
        firstYoutubeId: VIDEO,
        createdAt: '2026-12-24T00:00:00.000Z',
        updatedAt: '2026-12-24T00:00:00.000Z',
      },
    ],
  }));
  await page.goto('/watch/');
  const main = page.getByRole('main');
  await expect(main.getByText('検索で曲を探す/最近練習した曲から動画を開く')).toBeVisible();
  await expect(main.getByRole('heading', { name: '最近練習した曲' })).toBeVisible();
  await expect(main.getByRole('link', { name: '開く：やってみよう' })).toHaveAttribute(
    'href',
    /v=e2evideo002.*i=bass.*t=30/,
  );
  await expect(main.getByRole('heading', { name: 'お気に入り' })).toBeVisible();
  await expect(main.getByRole('link', { name: '開く：ともに' })).toBeVisible();
  await expect(main.getByRole('heading', { name: 'プレイリスト' })).toBeVisible();
  await main.getByRole('link', { name: '開く：練習リスト' }).click();
  await expect(page).toHaveURL(/\/playlist\/\?id=01ARZ3NDEKTSV4RRFFQ69G5FPL/);
});

test('マイページは再生履歴から開き、タブは 再生履歴→お気に入り→プレイリスト→登録した動画', async ({
  page,
}) => {
  await page.goto('/me/');
  const tabs = page.getByRole('navigation', { name: 'マイページの区分' }).getByRole('link');
  await expect(tabs).toHaveText(['再生履歴', 'お気に入り', 'プレイリスト', '登録した動画']);
  await expect(tabs.first()).toHaveAttribute('aria-current', 'page');
});

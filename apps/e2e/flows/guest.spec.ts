import { addFavorite, expect, openPlayer, test, VIDEO } from './fixtures';

test('トップから検索して、プレイヤーを開く', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('article').first()).toBeVisible();
  const search = page.getByRole('searchbox').first();
  await search.fill('わにま ともに');
  await search.press('Enter');
  await expect(page).toHaveURL(/\/search\/\?q=/);
  await expect(page.getByRole('article')).toHaveCount(1);
  await page.getByRole('article').getByRole('link').first().click();
  await expect(page).toHaveURL(new RegExp(`/watch/\\?v=${VIDEO}`));
  await expect(page.locator('iframe')).toHaveAttribute('data-video-id', VIDEO);
});

test('A点とB点の間を繰り返す', async ({ page }) => {
  await openPlayer(page);
  // 勝手に再生を始めない
  expect(await page.evaluate(() => Reflect.get(window, 'fakeYouTube').at)).toBeNull();
  await page.getByRole('button', { name: '再生', exact: true }).click();
  await page.waitForFunction(() => Reflect.get(window, 'fakeYouTube').getCurrentTime() > 1);
  await page.getByRole('button', { name: 'A点を設定' }).click();
  await page.waitForTimeout(1200);
  await page.getByRole('button', { name: 'B点を設定' }).click();
  // A点（1秒すぎ）へ2回以上戻る
  await page.waitForFunction(() => Reflect.get(window, 'fakeYouTube').seeks.length >= 2);
  const seeks = await page.evaluate<number[]>(() => Reflect.get(window, 'fakeYouTube').seeks);
  expect(new Set(seeks).size).toBe(1);
  expect(seeks[0]).toBeGreaterThanOrEqual(0.9);
  expect(seeks[0]).toBeLessThan(2.5);
});

test('プレイヤーのメニューを開くと、動画に重ならずに出て、閉じると消える', async ({ page }) => {
  await openPlayer(page);
  const nav = page.getByRole('navigation', { name: 'メインメニュー' });
  await expect(nav).toHaveCount(0);
  await page.keyboard.press('m');
  await expect(nav).toBeVisible();
  // 動き終わるまで待つ
  await page.waitForTimeout(300);
  const menu = (await nav.boundingBox())!;
  const video = (await page.locator('iframe').boundingBox())!;
  const apart = menu.x + menu.width <= video.x || menu.y >= video.y + video.height;
  expect(apart).toBe(true);
  await page.keyboard.press('m');
  await expect(nav).toHaveCount(0);
});

test('ログインせずに保存すると、ログインを案内する', async ({ page, api }) => {
  await addFavorite(page);
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('お気に入りに追加するにはログインしてください');
  await expect(dialog.getByRole('button', { name: 'Googleでログイン' })).toBeVisible();
  await dialog.getByRole('button', { name: 'あとで' }).click();
  await expect(dialog).toHaveCount(0);
  expect(api.sent).toEqual([]);
});

for (const [path, content] of [
  ['/', 'article'],
  ['/home/', 'article'],
  ['/search/?q=wanima', 'article'],
  [`/watch/?v=${VIDEO}`, 'iframe'],
  ['/terms/', 'h2'],
] as const) {
  test(`横にはみ出さない ${path}`, async ({ page }) => {
    await page.goto(path);
    // 中身が出てから測る
    await expect(page.locator(content).first()).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);
  });
}

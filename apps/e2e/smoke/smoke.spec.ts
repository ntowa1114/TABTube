import { expect, test } from '@playwright/test';

// 実際の環境に対して行う。データは書き込まない。
// YouTube の再生は自動操作では安定しないので、プレイヤーが用意できるところまでを見る

test('検索して、プレイヤーを開ける', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('article').first()).toBeVisible();
  const search = page.getByRole('searchbox').first();
  await search.fill('wanima');
  await search.press('Enter');
  await expect(page).toHaveURL(/\/search\/\?q=wanima/);
  await page.getByRole('article').first().getByRole('link').first().click();
  await expect(page).toHaveURL(/\/watch\/\?v=/);
  await expect(page.locator('iframe[src*="youtube.com/embed/"]')).toBeVisible();
});

test('ログインを押すと、Google のログインへ進む', async ({ page }) => {
  await page.goto('/me/');
  await page.getByRole('main').getByRole('button', { name: 'Googleでログイン' }).click();
  await page.waitForURL(/^https:\/\/accounts\.google\.com\//);
  // 戻り先が Google に登録されていないと、同じドメインのエラー画面になる
  await expect(page.getByRole('main').getByRole('textbox')).toBeVisible();
});

test('規約類を開ける', async ({ page }) => {
  for (const [path, title] of [
    ['/terms/', '利用規約'],
    ['/privacy/', 'プライバシーポリシー'],
  ]) {
    await page.goto(path!);
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  }
});

test('robots.txt とサイトマップがあり、ないページは 404、ログインが必要な API は 401', async ({
  page,
  request,
}) => {
  // 検索結果に出すのは tab-tube.com だけ。ここで開く CloudFront の URL は、prod でも出さない
  expect((await request.get('/')).headers()['x-robots-tag']).toBe('noindex');
  expect(await (await request.get('/robots.txt')).text()).toContain('GPTBot');
  expect(await (await request.get('/sitemap.xml')).text()).toContain('https://tab-tube.com/');
  expect((await page.goto('/nai-page/'))?.status()).toBe(404);
  await expect(page.getByText('ページが見つかりません')).toBeVisible();
  expect((await request.get('/api/v1/me')).status()).toBe(401);
  expect((await request.get('/api/v1/admin/reports')).status()).toBe(401);
});

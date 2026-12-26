import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const BEACON = 'https://static.cloudflareinsights.com/beacon.min.js';

/** 書き出したファイルを、本番のドメインで開いたように見せる。計測のスクリプトは空にする */
async function asProduction(page: Page, baseURL: string) {
  const loaded: string[] = [];
  await page.route('https://tab-tube.com/**', async (route) => {
    const url = new URL(route.request().url());
    if (/^\/(api|catalog)\//.test(url.pathname)) return route.fallback();
    await route.fulfill({ response: await route.fetch({ url: baseURL + url.pathname }) });
  });
  await page.route(BEACON, (route) => {
    loaded.push(page.url());
    return route.fulfill({
      contentType: 'text/javascript',
      headers: { 'access-control-allow-origin': '*' },
      body: '',
    });
  });
  return loaded;
}

test('アクセス解析は、本番のドメインで1回だけ読み込む', async ({ page, baseURL }) => {
  const loaded = await asProduction(page, baseURL!);
  await page.goto('https://tab-tube.com/home/');
  await expect(page.getByRole('article').first()).toBeVisible();
  await expect.poll(() => loaded.length).toBe(1);
  await page.getByRole('article').first().getByRole('link').first().click();
  await expect(page).toHaveURL(/\/watch\/\?v=/);
  await expect(page.locator('script[data-cf-beacon]')).toHaveCount(1);
  expect(loaded).toHaveLength(1);
  // 新しい読み込みを止め、残りを待ってから閉じる
  await page.goto('about:blank');
  await page.unrouteAll({ behavior: 'wait' });
});

test('本番のドメイン以外では、アクセス解析を読み込まない', async ({ page }) => {
  await page.goto('/home/');
  await expect(page.getByRole('article').first()).toBeVisible();
  await expect(page.locator('script[data-cf-beacon]')).toHaveCount(0);
});

import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const smokeUrl = process.env.SMOKE_BASE_URL;
const ci = !!process.env.CI;

/**
 * - pc・phone：書き出した Web（apps/web/out）を手元で配り、API・カタログ・YouTube は偽物に差し替える
 * - smoke：実際の環境（SMOKE_BASE_URL）を、未ログインで読むだけ
 */
export default defineConfig({
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  reporter: ci ? [['github'], ['list']] : 'list',
  timeout: 30_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  use: { locale: 'ja-JP', timezoneId: 'Asia/Tokyo', trace: 'retain-on-failure' },
  projects: [
    {
      name: 'pc',
      testDir: 'flows',
      use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${PORT}` },
    },
    {
      name: 'phone',
      testDir: 'flows',
      use: { ...devices['Pixel 7'], baseURL: `http://localhost:${PORT}` },
    },
    {
      name: 'smoke',
      testDir: 'smoke',
      use: { ...devices['Desktop Chrome'], baseURL: smokeUrl },
    },
  ],
  webServer: smokeUrl
    ? undefined
    : {
        command: `python3 -m http.server ${PORT} --bind 127.0.0.1 --directory ../web/out`,
        url: `http://localhost:${PORT}/`,
        reuseExistingServer: !ci,
        stderr: 'ignore',
      },
});

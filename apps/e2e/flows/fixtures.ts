import { test as base, expect, type Page } from '@playwright/test';
import type { Catalog, CatalogManifest } from '@tabtube/shared';

const ARTIST = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
export const VIDEO = 'e2evideo001';
export const NEW_VIDEO = 'e2evideo999';

const catalog: Catalog = {
  v: 1,
  generatedAt: '2026-01-01T00:00:00Z',
  artists: [{ id: ARTIST, name: 'WANIMA', norm: 'wanima わにま' }],
  videos: [
    {
      id: VIDEO,
      t: 'ともに',
      a: ARTIST,
      i: ['guitar', 'bass'],
      d: 120,
      f: 3,
      c: '2026-01-01T00:00:00Z',
      n: 'ともに wanima わにま',
    },
    {
      id: 'e2evideo002',
      t: 'やってみよう',
      a: ARTIST,
      i: ['bass'],
      d: 90,
      f: 1,
      c: '2026-01-02T00:00:00Z',
      n: 'やってみよう wanima わにま',
    },
  ],
};
const manifest: CatalogManifest = {
  url: '/catalog/e2e.json',
  count: catalog.videos.length,
  generatedAt: catalog.generatedAt,
};

/** ブラウザの中で動く、偽の YouTube IFrame Player API。時計だけを本物と同じように進める */
const FAKE_YOUTUBE = `(() => {
  window.YT = { Player: class {
    constructor(el, o) {
      this.o = o; this.time = 0; this.rate = 1; this.at = null;
      this.frame = document.createElement('iframe');
      this.frame.title = 'YouTube'; this.frame.dataset.videoId = o.videoId;
      this.frame.style.cssText = 'width:100%;height:100%';
      el.replaceWith(this.frame);
      window.fakeYouTube = this; this.seeks = [];
      setTimeout(() => o.events.onReady());
    }
    emit(data) { setTimeout(() => this.o.events.onStateChange({ data })); }
    hold() { this.time = this.getCurrentTime(); this.at = this.at && Date.now(); }
    getCurrentTime() { return this.time + (this.at ? ((Date.now() - this.at) / 1000) * this.rate : 0); }
    playVideo() { if (!this.at) this.at = Date.now(); this.emit(1); }
    pauseVideo() { this.hold(); this.at = null; this.emit(2); }
    seekTo(s) { this.seeks.push(s); this.time = s; this.at = this.at && Date.now(); }
    cueVideoById(v) { this.frame.dataset.videoId = v.videoId; this.time = v.startSeconds || 0; this.at = null; this.emit(5); }
    loadVideoById(v) { this.cueVideoById(v); this.at = Date.now(); this.emit(1); }
    end() { this.time = 120; this.at = null; this.emit(0); }
    getDuration() { return 120; }
    getPlaybackRate() { return this.rate; }
    setPlaybackRate(r) { this.hold(); this.rate = r; this.o.events.onPlaybackRateChange({ data: r }); }
    getAvailablePlaybackRates() { return [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2]; }
    destroy() { this.frame.remove(); }
  } };
  window.onYouTubeIframeAPIReady();
})();`;

type Handler = (body: unknown) => unknown;
export interface Api {
  /** 返事を決める。キーは「GET /me/loops」の形 */
  on(key: string, handler: Handler): void;
  /** 書き込みの記録 */
  sent: { key: string; body: unknown }[];
}

export const test = base.extend<{ api: Api; pageErrors: void }>({
  // どのテストでも、外のサービスには出ていかない
  api: [
    async ({ context, baseURL }, use) => {
      const handlers: Record<string, Handler> = {};
      const api: Api = { on: (key, handler) => (handlers[key] = handler), sent: [] };
      await context.route(
        (url) => url.origin !== baseURL,
        (route) =>
          route.request().url() === 'https://www.youtube.com/iframe_api'
            ? route.fulfill({ contentType: 'text/javascript', body: FAKE_YOUTUBE })
            : route.abort(),
      );
      await context.route('**/catalog/*', (route) =>
        route.fulfill({
          json: route.request().url().endsWith('manifest.json') ? manifest : catalog,
        }),
      );
      await context.route('**/api/v1/**', async (route) => {
        const request = route.request();
        const method = request.method();
        const key = `${method} ${new URL(request.url()).pathname.replace('/api/v1', '')}`;
        const body: unknown = request.postDataJSON();
        if (method !== 'GET') api.sent.push({ key, body });
        const handler = handlers[key];
        if (handler) return route.fulfill({ json: handler(body) });
        // 決めていない読み取りは空。書き込みは成功したことにする
        return method === 'GET'
          ? route.fulfill({ json: { items: [], youtubeIds: [] } })
          : route.fulfill({ status: 204 });
      });
      await use(api);
    },
    { auto: true },
  ],
  // 画面のどこかで例外が起きたら失敗にする
  pageErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await use();
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});

/** 偽のトークンを入れて、ログイン済みにする。クライアントIDは build:web と同じ */
export async function signIn(page: Page) {
  const now = Math.floor(Date.now() / 1000);
  const encode = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const jwt = (claims: object) =>
    `${encode({ alg: 'none' })}.${encode({ iat: now, exp: now + 3600, sub: 'u1', ...claims })}.x`;
  const prefix = 'CognitoIdentityServiceProvider.e2e-client';
  await page.addInitScript(
    (items) => {
      for (const [key, value] of Object.entries(items)) localStorage.setItem(key, value);
    },
    {
      [`${prefix}.LastAuthUser`]: 'u1',
      [`${prefix}.u1.accessToken`]: jwt({ username: 'u1' }),
      [`${prefix}.u1.idToken`]: jwt({ name: 'テスト' }),
      [`${prefix}.u1.refreshToken`]: 'x',
      [`${prefix}.u1.clockDrift`]: '0',
    },
  );
}

export async function openPlayer(page: Page) {
  await page.goto(`/watch/?v=${VIDEO}&i=guitar`);
  await expect(page.getByRole('button', { name: '再生', exact: true })).toBeEnabled();
}

/** 検索結果の1件目を、カードのメニューからお気に入りに入れる */
export async function addFavorite(page: Page) {
  await page.goto('/search/?q=ともに');
  await page
    .getByRole('article')
    .first()
    .getByRole('button', { name: /メニュー/ })
    .click();
  await page.getByRole('menuitem', { name: 'お気に入りに追加' }).click();
}

export { expect };

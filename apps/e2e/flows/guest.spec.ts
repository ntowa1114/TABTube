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

test('段階的テンポアップをオンにすると、ループのたびに速度が上がる', async ({ page }) => {
  await openPlayer(page);
  await page.getByRole('button', { name: '再生', exact: true }).click();
  await page.waitForFunction(() => Reflect.get(window, 'fakeYouTube').getCurrentTime() > 1);
  await page.getByRole('button', { name: 'A点を設定' }).click();
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: 'B点を設定' }).click();
  // A点とB点が決まると、区間パネルの下に出る。対象は下書きの範囲
  const dock = page.getByRole('region', { name: '段階的テンポアップ' });
  await expect(dock).toBeVisible();
  await expect(dock).toContainText('2回ごと・1×まで');
  await dock.getByRole('button', { name: 'テンポアップの設定' }).click();
  await dock.getByLabel('くり返す回数').selectOption('1');
  await dock.getByLabel('目標の速度').selectOption('1.5');
  await expect(dock).toContainText('1回ごと・1.5×まで');
  await page.getByRole('switch', { name: 'テンポアップ' }).click();
  await page.waitForFunction(
    () => Reflect.get(window, 'fakeYouTube').getPlaybackRate() >= 1.5,
    null,
    {
      timeout: 10_000,
    },
  );
  await expect(page.getByText('目標の 1.5× になりました')).toBeVisible();
  // A-Bをクリアすると引っ込む
  await page.getByRole('button', { name: 'A-B クリア' }).click();
  await expect(dock).toHaveCount(0);
});

test('ツールタブでプリロールを使うと、ループは A点の少し前へ戻る', async ({ page }) => {
  await openPlayer(page);
  await page.getByRole('tab', { name: 'ツール' }).click();
  // ボタンを押すとオンになり、何秒前からを選ぶ欄が出る
  const button = page.getByRole('button', { name: /^プリロール/ });
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await page
    .getByRole('region', { name: 'プリロール' })
    .getByLabel('A点の何秒前から')
    .selectOption('1');
  await expect(button).toContainText('1秒前から');

  await page.getByRole('button', { name: '再生', exact: true }).click();
  await page.waitForFunction(() => Reflect.get(window, 'fakeYouTube').getCurrentTime() > 2.5);
  const a = await page.evaluate<number>(() => Reflect.get(window, 'fakeYouTube').getCurrentTime());
  await page.getByRole('button', { name: 'A点を設定' }).click();
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: 'B点を設定' }).click();
  await page.waitForFunction(() => Reflect.get(window, 'fakeYouTube').seeks.length >= 1);
  const [seek] = await page.evaluate<number[]>(() => Reflect.get(window, 'fakeYouTube').seeks);
  expect(seek).toBeGreaterThan(a - 1.4);
  expect(seek).toBeLessThan(a - 0.6);
});

test('ゲストでも設定を開け、表示と再生の設定はこのブラウザに残る', async ({ page, api }) => {
  await page.goto('/home/');
  await page.getByRole('banner').getByRole('link', { name: '設定' }).click();
  await expect(page.getByRole('heading', { level: 1, name: '設定' })).toBeVisible();
  await expect(page.getByText('表示と再生の設定は、このブラウザに保存されます。')).toBeVisible();
  await page.getByText('ダーク', { exact: true }).click();
  await page.reload();
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');
  // ゲストのときはアカウントへ送らない
  expect(api.sent.filter((s) => s.key.includes('/me/settings'))).toEqual([]);
});

test('速度は0.05刻みの選択肢で動き、端では設定の案内を1回だけ出す', async ({ page }) => {
  await openPlayer(page);
  const slower = page.getByRole('button', { name: '速度を下げる（[）' });
  const rate = () => page.evaluate(() => Reflect.get(window, 'fakeYouTube').getPlaybackRate());
  await slower.click();
  await expect.poll(rate).toBe(0.95);
  for (let i = 0; i < 5; i++) await slower.click();
  await expect.poll(rate).toBe(0.25);
  await slower.click();
  await expect(page.getByText('いちばん遅い速度です。選択肢は設定で変えられます')).toBeVisible();
  await expect(page.getByRole('button', { name: '設定を開く' })).toBeVisible();
  // 案内は1回だけ。そのあとは端のボタンを押せない
  await expect(slower).toBeDisabled();
});

test('ツールタブのチューナーで、マイクの音の高さを測る', async ({ page }) => {
  // マイクの代わりに、110Hz（A2）の音を流す
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const context = new AudioContext();
      const tone = context.createOscillator();
      tone.frequency.value = 110;
      const out = context.createMediaStreamDestination();
      tone.connect(out);
      tone.start();
      return out.stream;
    };
  });
  await openPlayer(page);
  await page.getByRole('tab', { name: 'ツール' }).click();
  // ボタンを押すと窓が開き、そのまま測り始める
  await page.getByRole('button', { name: /^チューナー/ }).click();
  const tuner = page.getByRole('dialog', { name: 'チューナー' });
  await expect(tuner.getByText('合っています', { exact: true })).toBeVisible();
  await expect(tuner.getByText('110.0 Hz')).toBeVisible();
  await tuner.getByRole('button', { name: '終了' }).click();
  await expect(tuner).toHaveCount(0);
});

test('プレイヤーのメニューを開くと、動画に重ならずに出て、閉じると消える', async ({
  page,
  isMobile,
}) => {
  await openPlayer(page);
  const nav = page.getByRole('navigation', { name: 'メインメニュー' });
  await expect(nav).toHaveCount(0);
  const before = await page.locator('iframe').boundingBox();
  await page.keyboard.press('m');
  await expect(nav).toBeVisible();
  // 中身が滑り込み終わるまで待つ
  await page.waitForTimeout(300);
  const menu = (await nav.boundingBox())!;
  const video = (await page.locator('iframe').boundingBox())!;
  // メニューを出しても、動画は動かない
  expect(video).toEqual(before);
  const apart = menu.x + menu.width <= video.x || menu.y >= video.y + video.height;
  expect(apart).toBe(true);
  await page.keyboard.press('m');
  await expect(nav).toHaveCount(0);
  if (isMobile) return;

  // 左端にカーソルを寄せると出て、離すと閉じる。メニューのない高さでも同じ
  await page.mouse.move(5, 80);
  await expect(nav).toBeVisible();
  await page.mouse.move(400, 300);
  await expect(nav).toHaveCount(0);
});

test('連続再生をオンにすると、曲が終わったら次の曲を再生する', async ({ page, api }) => {
  const list = '01ARZ3NDEKTSV4RRFFQ69G5FPL';
  const song = (youtubeId: string, songTitle: string, pos: string) => ({
    itemId: `item-${youtubeId}`,
    youtubeId,
    instrument: 'bass',
    pos,
    video: { songTitle, artist: { id: 'a', name: 'WANIMA' }, durationSec: 120 },
  });
  api.on(`GET /playlists/${list}`, () => ({
    id: list,
    name: 'セトリ',
    visibility: 'link',
    isOwner: false,
    updatedAt: '2026-01-01T00:00:00Z',
    items: [song(VIDEO, 'ともに', 'a'), song('e2evideo002', 'やってみよう', 'b')],
  }));
  const fake = (run: string) =>
    page.evaluate((code) => new Function('yt', code)(Reflect.get(window, 'fakeYouTube')), run);
  const play = page.getByRole('button', { name: '再生', exact: true });

  // はじめはオフ。曲が終わっても、そのまま止まる
  await page.goto(`/watch/?v=${VIDEO}&i=bass&list=${list}`);
  const autoplay = page.getByRole('switch', { name: '連続再生' });
  await expect(autoplay).toHaveAttribute('aria-checked', 'false');
  await play.click();
  await fake('yt.end()');
  await expect(play).toBeVisible();
  await expect(page).toHaveURL(new RegExp(VIDEO));

  await autoplay.click();
  await play.click();
  await fake('yt.end()');
  await expect(page).toHaveURL(/v=e2evideo002/);
  await expect(page.locator('iframe')).toHaveAttribute('data-video-id', 'e2evideo002');
  await expect(page.getByRole('button', { name: '一時停止', exact: true })).toBeVisible();

  // 最後の曲では止まる
  await fake('yt.end()');
  await expect(play).toBeVisible();
  await expect(page).toHaveURL(/v=e2evideo002/);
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

// 634px は iPhone の Safari でバーが出ているときの高さ。500px は操作ボタンを固定しない低い画面
for (const height of [634, 740, 500]) {
  test(`スマホでスクロールしても、動画が操作ボタンに隠れない（高さ${height}px）`, async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'スマホの配置だけの確認');
    await page.setViewportSize({ width: 393, height });
    await openPlayer(page);
    const video = page.locator('iframe');
    const play = page.getByRole('button', { name: '再生', exact: true });
    const max = await page.evaluate(
      () => document.documentElement.scrollHeight - window.innerHeight,
    );
    expect(max).toBeGreaterThan(200);
    for (let y = 0; y <= max; y += 40) {
      await page.evaluate((top) => window.scrollTo(0, top), y);
      // 動画の上から下まで、手前にほかのものが重なっていない
      const covered = await video.evaluate((el) => {
        const { left, top, width, height } = el.getBoundingClientRect();
        return [0.02, 0.25, 0.5, 0.75, 0.98]
          .map((r) => top + height * r)
          .filter((py) => py >= 0 && document.elementFromPoint(left + width / 2, py) !== el);
      });
      expect(covered, `スクロール ${y}px`).toEqual([]);
    }
    const box = (await video.boundingBox())!;
    expect(box.y).toBeCloseTo(0, 0);
    // 固定する高さでは、再生ボタンが動画のすぐ下に残る
    if (height >= 560) {
      const button = (await play.boundingBox())!;
      expect(button.y).toBeGreaterThanOrEqual(box.y + box.height);
      expect(button.y).toBeLessThan(box.y + box.height + 20);
    }
  });
}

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

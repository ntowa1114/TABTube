import { afterEach, describe, expect, it, vi } from 'vitest';
import { motionSetting, themeSetting, watchAppearance } from '@/lib/theme';
import { THEME_KEY, THEME_SCRIPT } from '@/lib/theme-script';

const root = document.documentElement;
const deviceIsDark = (dark: boolean) =>
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (media) =>
      ({
        media,
        matches: dark,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  );
const runScript = () => new Function('matchMedia', THEME_SCRIPT)(window.matchMedia);

afterEach(() => {
  delete root.dataset.theme;
  delete root.dataset.motion;
});

describe('テーマ', () => {
  it('描画前のスクリプト：設定 → 端末の順に決める', () => {
    deviceIsDark(true);
    runScript();
    expect(root.dataset.theme).toBe('dark');
    window.localStorage.setItem(THEME_KEY, 'light');
    runScript();
    expect(root.dataset.theme).toBe('light');
    window.localStorage.setItem(THEME_KEY, 'おかしな値');
    runScript();
    expect(root.dataset.theme).toBe('dark');
  });

  it('設定を変えるとすぐに反映し、「端末に合わせる」は保存しない', () => {
    deviceIsDark(false);
    const stop = watchAppearance();
    themeSetting.set('dark');
    motionSetting.set('reduce');
    expect(root.dataset).toMatchObject({ theme: 'dark', motion: 'reduce' });
    themeSetting.set('system');
    motionSetting.set('system');
    expect(root.dataset.theme).toBe('light');
    expect(root.dataset.motion).toBeUndefined();
    expect(window.localStorage.getItem(THEME_KEY)).toBeNull();
    stop();
  });
});

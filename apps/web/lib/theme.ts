import { createStoredValue } from './stored-value';
import { MOTION_KEY, THEME_KEY } from './theme-script';

export const THEMES = ['light', 'dark', 'system'] as const;
export type Theme = (typeof THEMES)[number];
export const MOTIONS = ['system', 'reduce'] as const;
export type Motion = (typeof MOTIONS)[number];

export const themeSetting = createStoredValue<Theme>(THEME_KEY, THEMES, 'system');
export const motionSetting = createStoredValue<Motion>(MOTION_KEY, MOTIONS, 'system');

export function applyAppearance(): void {
  const root = document.documentElement;
  const theme = themeSetting.get();
  const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  root.dataset.theme = theme === 'system' ? (dark ? 'dark' : 'light') : theme;
  if (motionSetting.get() === 'reduce') root.dataset.motion = 'reduce';
  else delete root.dataset.motion;
}

/** 設定の変更と、端末側のテーマの切り替えに追従する */
export function watchAppearance(): () => void {
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  applyAppearance();
  media.addEventListener('change', applyAppearance);
  const offTheme = themeSetting.subscribe(applyAppearance);
  const offMotion = motionSetting.subscribe(applyAppearance);
  return () => {
    media.removeEventListener('change', applyAppearance);
    offTheme();
    offMotion();
  };
}

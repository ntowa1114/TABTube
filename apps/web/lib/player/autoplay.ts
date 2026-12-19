import { createStoredValue } from '../stored-value';

/** 連続再生。YouTube の規約に合わせ、利用者が選ぶまではオフにする */
export const autoplaySetting = createStoredValue('tabtube.autoplay.v1', ['on', 'off'], 'off');

/** 動画が、今見ている画面に半分以上出ているか。見えないまま次の曲を始めない（YouTube の規約） */
export function isMostlyVisible(el: Element | null): boolean {
  if (!el || document.visibilityState !== 'visible') return false;
  const r = el.getBoundingClientRect();
  const width = Math.min(r.right, window.innerWidth) - Math.max(r.left, 0);
  const height = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0);
  return width > 0 && height > 0 && width * height > (r.width * r.height) / 2;
}

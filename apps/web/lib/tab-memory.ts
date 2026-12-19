import { routeOf, type TabId } from './nav';

/** タブごとに、最後に見ていた URL とスクロール位置を覚える（02 §1）。再読み込みすると消える */
const places = new Map<TabId, { url: string; scroll: number }>();
let restoring: number | null = null;

export function rememberPlace(): void {
  const tab = routeOf(window.location.pathname)?.tab;
  if (!tab) return;
  places.set(tab, {
    url: window.location.pathname + window.location.search,
    scroll: window.scrollY,
  });
}

/** 別のタブへ移るときの行き先。見ていた場所があれば、次の描画でスクロール位置も戻す */
export function leaveFor(tab: TabId): string | null {
  const place = places.get(tab);
  if (!place) return null;
  restoring = place.scroll;
  return place.url;
}

export function forgetPlace(tab: TabId): void {
  places.delete(tab);
}

export function takeRestoreScroll(): number | null {
  const value = restoring;
  restoring = null;
  return value;
}

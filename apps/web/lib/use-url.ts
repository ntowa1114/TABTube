import { isInstrument } from '@tabtube/shared';
import { useSearchParams } from 'next/navigation';
import { useCallback, useState, useSyncExternalStore } from 'react';
import type { InstrumentFilterValue } from './instruments';

/** クエリだけを書き換える（履歴は増やさない）。Next.js は replaceState に追従して useSearchParams を更新する */
export function replaceQuery(changes: Record<string, string | null>): void {
  const url = new URL(window.location.href);
  for (const [key, value] of Object.entries(changes)) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  window.history.replaceState(null, '', url.pathname + url.search);
}

export function parseFilter(value: string | null): InstrumentFilterValue {
  return value === 'others' || isInstrument(value) ? value : 'all';
}

/** 楽器の絞り込みを ?i= に残す */
export function useFilterParam(): [InstrumentFilterValue, (value: InstrumentFilterValue) => void] {
  const filter = parseFilter(useSearchParams().get('i'));
  const setFilter = useCallback(
    (value: InstrumentFilterValue) => replaceQuery({ i: value === 'all' ? null : value }),
    [],
  );
  return [filter, setFilter];
}

const PAGE_SIZE = 20;
const shownCounts = new Map<string, number>();

/** 「もっと見る」で増やした件数。戻ってきたときに同じ位置まで表示できるよう、条件ごとに覚える */
export function useShownCount(key: string): [number, () => void] {
  const [state, setState] = useState({ key: '', count: 0 });
  const count = state.key === key ? state.count : (shownCounts.get(key) ?? PAGE_SIZE);
  const more = () => {
    shownCounts.set(key, count + PAGE_SIZE);
    setState({ key, count: count + PAGE_SIZE });
  };
  return [count, more];
}

const DESKTOP = '(min-width: 1024px)';

/** 1024px 以上か。書き出したHTMLではスマホとして扱う */
export function useIsDesktop(): boolean {
  return useSyncExternalStore(
    (listener) => {
      const media = window.matchMedia(DESKTOP);
      media.addEventListener('change', listener);
      return () => media.removeEventListener('change', listener);
    },
    () => window.matchMedia(DESKTOP).matches,
    () => false,
  );
}

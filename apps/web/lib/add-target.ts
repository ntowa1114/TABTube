import { normalizePath } from './nav';
import { readItem, writeItem } from './storage';
import { createStore, useStore } from './store';

/** 「曲を探して追加」で選んだプレイリスト。検索とアーティストの画面では、≡+ でここへ直接入れる */
export interface AddTarget {
  id: string;
  name: string;
}

const KEY = 'tabtube.addTarget.v1';
const PATHS = ['/search', '/artist'];

function read(): AddTarget | null {
  try {
    const value = JSON.parse(readItem('session', KEY) ?? 'null') as AddTarget | null;
    return typeof value?.id === 'string' && typeof value.name === 'string' ? value : null;
  } catch {
    return null;
  }
}

const store = createStore<{ target: AddTarget | null }>({ target: null });
if (typeof window !== 'undefined') store.set({ target: read() });

export function setAddTarget(target: AddTarget | null): void {
  writeItem('session', KEY, target && JSON.stringify(target));
  store.set({ target });
}

/** その画面で使う追加先。ほかの画面では、いつもの選ぶ画面（M-04）を出す */
export function addTargetOn(pathname: string): AddTarget | null {
  return PATHS.includes(normalizePath(pathname)) ? store.get().target : null;
}

export const useAddTarget = () => useStore(store, (s) => s.target);

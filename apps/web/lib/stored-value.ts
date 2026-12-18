import { useSyncExternalStore } from 'react';
import { readItem, writeItem } from './storage';

export interface StoredValue<T extends string> {
  get(): T;
  set(value: T): void;
  subscribe(listener: () => void): () => void;
  /** 書き出し時（サーバー側）と最初の描画で使う値 */
  initial: T;
}

/** localStorage の1項目を、別のタブでの変更も含めて React から読めるようにする */
export function createStoredValue<T extends string>(
  key: string,
  allowed: readonly T[],
  initial: T,
): StoredValue<T> {
  const listeners = new Set<() => void>();
  const parse = (raw: string | null): T =>
    (allowed as readonly (string | null)[]).includes(raw) ? (raw as T) : initial;

  return {
    initial,
    get: () => parse(readItem('local', key)),
    set(value) {
      writeItem('local', key, value === initial ? null : value);
      for (const listener of listeners) listener();
    },
    subscribe(listener) {
      const onStorage = (e: StorageEvent) => {
        if (e.key === key || e.key === null) listener();
      };
      listeners.add(listener);
      window.addEventListener('storage', onStorage);
      return () => {
        listeners.delete(listener);
        window.removeEventListener('storage', onStorage);
      };
    },
  };
}

export function useStoredValue<T extends string>(store: StoredValue<T>): T {
  return useSyncExternalStore(store.subscribe, store.get, () => store.initial);
}

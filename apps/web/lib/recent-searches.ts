import { useSyncExternalStore } from 'react';
import { readItem, writeItem } from './storage';

const KEY = 'tabtube.recentSearches.v1';
const LIMIT = 5;
const EMPTY: string[] = [];
const listeners = new Set<() => void>();
let cache: { raw: string | null; value: string[] } = { raw: null, value: EMPTY };

function read(): string[] {
  const raw = readItem('local', KEY);
  // useSyncExternalStore は、変わっていなければ同じ配列を返す必要がある
  if (raw === cache.raw) return cache.value;
  let value = EMPTY;
  try {
    const parsed: unknown = JSON.parse(raw ?? '[]');
    if (Array.isArray(parsed)) value = parsed.filter((v) => typeof v === 'string').slice(0, LIMIT);
  } catch {
    // 壊れていたら空として扱う
  }
  cache = { raw, value };
  return value;
}

export function addRecentSearch(q: string): void {
  const text = q.trim().slice(0, 100);
  if (text === '') return;
  writeItem(
    'local',
    KEY,
    JSON.stringify([text, ...read().filter((v) => v !== text)].slice(0, LIMIT)),
  );
  for (const listener of listeners) listener();
}

export function useRecentSearches(): string[] {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    read,
    () => EMPTY,
  );
}

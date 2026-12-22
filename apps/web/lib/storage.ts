/** プライベートモードや容量不足で例外になっても、画面を止めない */
type Kind = 'local' | 'session';

function storage(kind: Kind): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return kind === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

export function readItem(kind: Kind, key: string): string | null {
  try {
    return storage(kind)?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

const localWriteListeners = new Set<(key: string) => void>();

/** localStorage に書いたときに呼ばれる（設定をアカウントへ送るのに使う。#72） */
export function onLocalWrite(listener: (key: string) => void): () => void {
  localWriteListeners.add(listener);
  return () => {
    localWriteListeners.delete(listener);
  };
}

export function writeItem(kind: Kind, key: string, value: string | null): void {
  if (kind === 'local') for (const listener of localWriteListeners) listener(key);
  try {
    if (value === null) storage(kind)?.removeItem(key);
    else storage(kind)?.setItem(key, value);
  } catch {
    // 保存できなくても、その場の操作は続けられる
  }
}

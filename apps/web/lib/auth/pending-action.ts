import type { Instrument } from '@tabtube/shared';
import { readItem, writeItem } from '../storage';

/** ログインが必要な操作。ログインから戻ったら、続きを実行する */
export type PendingAction =
  | { type: 'toggleFavorite'; youtubeId: string }
  | { type: 'addToPlaylist'; youtubeId: string; instrument: Instrument }
  | { type: 'copyPlaylist'; playlistId: string }
  | { type: 'saveLoop'; youtubeId: string; a: number; b: number }
  | { type: 'youtubeSearch'; q: string }
  | { type: 'registerVideo'; youtubeId?: string }
  | { type: 'addInstruments'; youtubeId: string }
  | { type: 'report'; youtubeId: string };
export type PendingActionType = PendingAction['type'];

const ACTION_KEY = 'tabtube.pendingAction.v1';
const RETURN_KEY = 'tabtube.returnTo.v1';
/** 途中でやめたログインの操作が、後になって動かないようにする */
const MAX_AGE_MS = 10 * 60 * 1000;

/** 同じサイトのパスだけを通す（外のサイトへ飛ばされないように） */
export function safeReturnTo(value: string | null | undefined): string | null {
  if (!value || !value.startsWith('/')) return null;
  try {
    const url = new URL(value, window.location.origin);
    if (url.origin !== window.location.origin) return null;
    if (url.pathname.startsWith('/auth/')) return null;
    return url.pathname + url.search + url.hash;
  } catch {
    return null;
  }
}

/** ログインへ進む直前に呼ぶ。前の操作が残っていれば上書き（なければ消す） */
export function rememberLogin(returnTo: string, action?: PendingAction): void {
  writeItem('session', RETURN_KEY, safeReturnTo(returnTo));
  writeItem('session', ACTION_KEY, action ? JSON.stringify({ action, savedAt: Date.now() }) : null);
}

export function takeReturnTo(): string | null {
  const value = safeReturnTo(readItem('session', RETURN_KEY));
  writeItem('session', RETURN_KEY, null);
  return value;
}

/** 指定した種類の操作が残っていれば取り出す（1回だけ） */
export function takePendingAction<T extends PendingActionType>(
  type: T,
): Extract<PendingAction, { type: T }> | null {
  const raw = readItem('session', ACTION_KEY);
  if (!raw) return null;
  try {
    const { action, savedAt } = JSON.parse(raw) as { action: PendingAction; savedAt: number };
    if (Date.now() - savedAt > MAX_AGE_MS) {
      writeItem('session', ACTION_KEY, null);
      return null;
    }
    if (action.type !== type) return null;
    writeItem('session', ACTION_KEY, null);
    return action as Extract<PendingAction, { type: T }>;
  } catch {
    writeItem('session', ACTION_KEY, null);
    return null;
  }
}

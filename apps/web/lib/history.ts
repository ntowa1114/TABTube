import {
  GUEST_HISTORY_STORAGE_KEY,
  guestHistorySchema,
  HISTORY_LIMIT,
  type HistoryEntry,
} from '@tabtube/shared';
import { readItem, writeItem } from './storage';

/** 未ログインの再生履歴（新しい順） */
export function readGuestHistory(): HistoryEntry[] {
  const raw = readItem('local', GUEST_HISTORY_STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed = guestHistorySchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data.sort((a, b) => b.openedAt.localeCompare(a.openedAt)) : [];
  } catch {
    return [];
  }
}

/** 同じ動画は最新の1件だけ残す */
export function writeGuestHistory(entry: HistoryEntry): void {
  const rest = readGuestHistory().filter((e) => e.youtubeId !== entry.youtubeId);
  const items = [entry, ...rest].slice(0, HISTORY_LIMIT);
  writeItem('local', GUEST_HISTORY_STORAGE_KEY, JSON.stringify(items));
}

export const clearGuestHistory = () => writeItem('local', GUEST_HISTORY_STORAGE_KEY, null);

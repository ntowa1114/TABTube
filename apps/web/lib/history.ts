import { guestHistorySchema, type HistoryEntry } from '@tabtube/shared';
import { readItem } from './storage';

export const GUEST_HISTORY_KEY = 'tabtube.history.v1';

/** 未ログインの再生履歴（新しい順）。書き込むのはプレイヤー（P5-4） */
export function readGuestHistory(): HistoryEntry[] {
  const raw = readItem('local', GUEST_HISTORY_KEY);
  if (!raw) return [];
  try {
    const parsed = guestHistorySchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data.sort((a, b) => b.openedAt.localeCompare(a.openedAt)) : [];
  } catch {
    return [];
  }
}

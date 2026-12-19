import { readItem, writeItem } from './storage';

const KEY = 'tabtube.flash.v1';

/** ページ全体が読み込み直されたあとに出す、1回だけのお知らせ */
export const leaveFlash = (message: string) => writeItem('session', KEY, message);

export function takeFlash(): string | null {
  const message = readItem('session', KEY);
  if (message) writeItem('session', KEY, null);
  return message;
}

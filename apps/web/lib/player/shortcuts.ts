export type ShortcutAction =
  | { type: 'toggle' }
  | { type: 'seekBy'; sec: number }
  | { type: 'restart' }
  | { type: 'setPoint'; point: 'a' | 'b' }
  | { type: 'toggleLoop' }
  | { type: 'clearLoop' }
  | { type: 'stepRate'; direction: -1 | 1 }
  | { type: 'resetRate' }
  | { type: 'saveLoop' }
  | { type: 'loadLoop'; index: number }
  | { type: 'moveSong'; direction: -1 | 1 }
  | { type: 'favorite' }
  | { type: 'nav' }
  | { type: 'help' };

type KeyInput = Pick<
  KeyboardEvent,
  'code' | 'key' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey' | 'repeat'
>;

const LETTERS: Record<string, ShortcutAction> = {
  Space: { type: 'toggle' },
  Home: { type: 'restart' },
  KeyA: { type: 'setPoint', point: 'a' },
  KeyB: { type: 'setPoint', point: 'b' },
  KeyL: { type: 'toggleLoop' },
  KeyC: { type: 'clearLoop' },
  KeyR: { type: 'resetRate' },
  KeyS: { type: 'saveLoop' },
  KeyN: { type: 'moveSong', direction: 1 },
  KeyP: { type: 'moveSong', direction: -1 },
  KeyF: { type: 'favorite' },
  KeyM: { type: 'nav' },
};

/** 日本語入力がオンでも効くよう、文字ではなくキーの位置（code）で判定する */
export function matchShortcut(e: KeyInput): ShortcutAction | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  if (e.code === 'ArrowLeft') return { type: 'seekBy', sec: e.shiftKey ? -10 : -3 };
  if (e.code === 'ArrowRight') return { type: 'seekBy', sec: e.shiftKey ? 10 : 3 };
  // [ と ] だけは、日本語配列と英語配列で位置がずれる。入力された文字がわかるときはそちらで決める
  if (e.key === '[' || e.key === '「') return { type: 'stepRate', direction: -1 };
  if (e.key === ']' || e.key === '」') return { type: 'stepRate', direction: 1 };
  if (e.repeat) return null;
  if (e.shiftKey) return e.code === 'Slash' ? { type: 'help' } : null;
  const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
  if (digit) return { type: 'loadLoop', index: Number(digit[1]) - 1 };
  if (e.key !== '@' && e.code === 'BracketLeft') return { type: 'stepRate', direction: -1 };
  if (e.code === 'BracketRight') return { type: 'stepRate', direction: 1 };
  return LETTERS[e.code] ?? null;
}

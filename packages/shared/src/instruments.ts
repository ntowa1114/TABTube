/** API・DB で使う楽器の値。並び順は画面の表示順（ギター → ベース → ドラム → キーボード → その他） */
export const INSTRUMENTS = ['guitar', 'bass', 'drums', 'keyboard', 'other'] as const;

export type Instrument = (typeof INSTRUMENTS)[number];

export const INSTRUMENT_LABELS: Record<Instrument, string> = {
  guitar: 'ギター',
  bass: 'ベース',
  drums: 'ドラム',
  keyboard: 'キーボード',
  other: 'その他',
};

export function isInstrument(value: unknown): value is Instrument {
  return typeof value === 'string' && (INSTRUMENTS as readonly string[]).includes(value);
}

/** 重複を除き、表示順に並べる */
export function sortInstruments(values: Iterable<Instrument>): Instrument[] {
  const set = new Set(values);
  return INSTRUMENTS.filter((i) => set.has(i));
}

/**
 * 楽器を表す単語を楽器の値に変換する。検索語の楽器フィルターと、旧データの変換（「ギター」「Guitar」）に使う。
 * 該当しなければ null。
 */
export function toInstrument(word: string): Instrument | null {
  const w = word.normalize('NFKC').trim().toLowerCase();
  if (w === '') return null;
  if (['guitar', 'ギター', 'ぎたー'].includes(w)) return 'guitar';
  if (['bass', 'ベース', 'べーす'].includes(w)) return 'bass';
  if (['drums', 'drum', 'ドラム', 'どらむ'].includes(w)) return 'drums';
  if (['keyboard', 'piano', 'キーボード', 'きーぼーど', 'ピアノ', 'ぴあの'].includes(w)) {
    return 'keyboard';
  }
  if (['other', 'その他', 'そのた'].includes(w)) return 'other';
  return null;
}

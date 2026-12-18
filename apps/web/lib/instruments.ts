import { INSTRUMENT_LABELS, type Instrument } from '@tabtube/shared';
import { Drum, Guitar, Music, Piano, type LucideIcon } from 'lucide-react';

/** others は「その他の楽器」（ドラム・キーボード・その他をまとめたもの） */
export type InstrumentFilterValue = 'all' | 'others' | Instrument;

export const OTHER_INSTRUMENTS = ['drums', 'keyboard', 'other'] as const satisfies Instrument[];

export const isOtherInstrument = (value: string): boolean =>
  (OTHER_INSTRUMENTS as readonly string[]).includes(value);

export function matchesInstrument(filter: InstrumentFilterValue, list: Instrument[]): boolean {
  if (filter === 'all') return true;
  if (filter === 'others') return list.some(isOtherInstrument);
  return list.includes(filter);
}

export const INSTRUMENT_VIEW: Record<
  Instrument,
  { label: string; icon: LucideIcon; badge: string }
> = {
  guitar: { label: INSTRUMENT_LABELS.guitar, icon: Guitar, badge: 'bg-guitar-bg text-guitar-fg' },
  bass: { label: INSTRUMENT_LABELS.bass, icon: Guitar, badge: 'bg-bass-bg text-bass-fg' },
  drums: { label: INSTRUMENT_LABELS.drums, icon: Drum, badge: 'bg-drums-bg text-drums-fg' },
  keyboard: { label: INSTRUMENT_LABELS.keyboard, icon: Piano, badge: 'bg-keys-bg text-keys-fg' },
  other: { label: INSTRUMENT_LABELS.other, icon: Music, badge: 'bg-other-bg text-other-fg' },
};

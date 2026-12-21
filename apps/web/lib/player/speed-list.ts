import { useSyncExternalStore } from 'react';
import { createStore, useStore } from '../store';
import { readItem, writeItem } from '../storage';
import { createStoredValue } from '../stored-value';

/** YouTube の埋め込みプレイヤーが受け付ける範囲。0.05刻みも効く（12/22 に dev で実測。A-20） */
export const MIN_RATE = 0.25;
export const MAX_RATE = 2;
export const RATE_STEP = 0.05;
/** 少なくとも2つは残す。1つだと −／＋ が使えない */
export const MIN_RATES = 2;

export const DEFAULT_RATES: readonly number[] = [0.25, 0.5, 0.75, 0.85, 0.9, 0.95, 1, 1.25, 1.5];

/** 0.05 刻みに丸めた値。範囲の外や刻みから外れた値は null */
export function normalizeRate(value: number): number | null {
  if (!Number.isFinite(value)) return null;
  const steps = Math.round(value / RATE_STEP);
  if (Math.abs(steps * RATE_STEP - value) > 1e-6) return null;
  const rate = Number((steps * RATE_STEP).toFixed(2));
  return rate >= MIN_RATE && rate <= MAX_RATE ? rate : null;
}

/** 選べる速度すべて（0.25〜2を0.05刻み）。文字列で、目標の速度の保存に使う */
export const ALL_RATES: readonly string[] = Array.from(
  { length: Math.round((MAX_RATE - MIN_RATE) / RATE_STEP) + 1 },
  (_, i) => String(Number((MIN_RATE + i * RATE_STEP).toFixed(2))),
);

/** 保存した文字列から一覧を作る。壊れていれば初期値 */
export function parseRates(raw: string | null): readonly number[] {
  if (!raw) return DEFAULT_RATES;
  const rates = raw.split(',').map((part) => normalizeRate(Number(part)));
  if (rates.some((rate) => rate === null)) return DEFAULT_RATES;
  const unique = [...new Set(rates as number[])].sort((x, y) => x - y);
  return unique.length >= MIN_RATES ? unique : DEFAULT_RATES;
}

const KEY = 'tabtube.speeds.v1';
const listeners = new Set<() => void>();
let cache: { raw: string | null; rates: readonly number[] } = { raw: null, rates: DEFAULT_RATES };

/** 端末に覚える「速度の選択肢」。小さい順で、重なりはない */
export const speedList = {
  get(): readonly number[] {
    const raw = readItem('local', KEY);
    if (raw !== cache.raw) cache = { raw, rates: parseRates(raw) };
    return cache.rates;
  },
  set(rates: readonly number[]): void {
    const sorted = [...new Set(rates)].sort((x, y) => x - y);
    const same = sorted.join() === DEFAULT_RATES.join();
    writeItem('local', KEY, same || sorted.length < MIN_RATES ? null : sorted.join(','));
    for (const listener of listeners) listener();
  },
  reset(): void {
    writeItem('local', KEY, null);
    for (const listener of listeners) listener();
  },
  subscribe(listener: () => void): () => void {
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY || e.key === null) listener();
    };
    listeners.add(listener);
    window.addEventListener('storage', onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener('storage', onStorage);
    };
  },
};

export function useSpeedList(): readonly number[] {
  return useSyncExternalStore(speedList.subscribe, speedList.get, () => DEFAULT_RATES);
}

// ---- 端に達したときの案内 ----

/** 「今後は表示しない」を押したら off */
export const speedHintSetting = createStoredValue('tabtube.speedhint.v1', ['on', 'off'], 'on');
/** 画面を開いている間に1回だけ出す */
const hintSession = createStore({ shown: false });

/** 案内をまだ出せるか */
export function canShowSpeedHint(): boolean {
  return speedHintSetting.get() === 'on' && !hintSession.get().shown;
}

export function markSpeedHintShown(): void {
  hintSession.set({ shown: true });
}

export function useSpeedHintAvailable(): boolean {
  const on = useSyncExternalStore(
    speedHintSetting.subscribe,
    speedHintSetting.get,
    () => speedHintSetting.initial,
  );
  const shown = useStore(hintSession, (s) => s.shown);
  return on === 'on' && !shown;
}

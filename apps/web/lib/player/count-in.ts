import { createStore, useStore, type Store } from '../store';
import { readItem, writeItem } from '../storage';
import { createStoredValue } from '../stored-value';
import { player, type PlayerController } from './controller';

/** ツールタブの「プリロール」と「カウントイン」（05 §2-10、#46） */

export const PREROLL_SECONDS = ['1', '2', '3', '4', '5'] as const;
export const COUNT_BEATS = ['2', '3', '4', '6', '8'] as const;
export const MIN_BPM = 40;
export const MAX_BPM = 240;
export const DEFAULT_BPM = 100;

const onOff = ['on', 'off'] as const;
export const prerollSetting = createStoredValue('tabtube.preroll.v1', onOff, 'off');
export const prerollSecondsSetting = createStoredValue(
  'tabtube.preroll.sec.v1',
  PREROLL_SECONDS,
  '2',
);
export const countInSetting = createStoredValue('tabtube.countin.v1', onOff, 'off');
export const countInBeatsSetting = createStoredValue('tabtube.countin.beats.v1', COUNT_BEATS, '4');
/** off なら、再生ボタンで始めるときだけ数える */
export const countInEveryLoopSetting = createStoredValue('tabtube.countin.loop.v1', onOff, 'off');

export function clampBpm(value: number): number {
  return Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(value)));
}

/** タップした時刻（ミリ秒）から、1×のときのテンポを出す。2回未満なら null */
export function tapBpm(taps: readonly number[], rate: number): number | null {
  if (taps.length < 2) return null;
  const span = (taps.at(-1)! - taps[0]!) / (taps.length - 1);
  return span > 0 ? clampBpm(60_000 / span / rate) : null;
}

// ---- 曲ごとのテンポ（端末に覚える） ----

const BPM_KEY = 'tabtube.bpm.v1';
const BPM_LIMIT = 200;

function readBpms(): Record<string, number> {
  try {
    const value: unknown = JSON.parse(readItem('local', BPM_KEY) ?? '{}');
    return value && typeof value === 'object' ? (value as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function savedBpm(youtubeId: string | null): number {
  const value = youtubeId ? readBpms()[youtubeId] : undefined;
  return typeof value === 'number' && Number.isFinite(value) ? clampBpm(value) : DEFAULT_BPM;
}

function saveBpm(youtubeId: string, bpm: number): void {
  const { [youtubeId]: _, ...rest } = readBpms();
  // 新しいものを後ろに置き、古いものから捨てる
  const entries = [...Object.entries(rest), [youtubeId, bpm] as const].slice(-BPM_LIMIT);
  writeItem('local', BPM_KEY, JSON.stringify(Object.fromEntries(entries)));
}

// ---- クリック音 ----

export interface Clicker {
  /** 再生ボタンを押した操作の中で呼ぶ（ブラウザは操作なしに音を出させない） */
  resume(): void;
  /** delay 秒後に1回鳴らす。accent は1拍目 */
  click(delay: number, accent: boolean): void;
  stop(): void;
}

export function webClicker(): Clicker | null {
  if (typeof window === 'undefined') return null;
  const Context =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Context) return null;
  const ctx = new Context();
  const sounding = new Set<OscillatorNode>();
  return {
    resume: () => void ctx.resume().catch(() => undefined),
    click(delay, accent) {
      const at = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = accent ? 1600 : 1000;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.6, at + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.06);
      osc.connect(gain).connect(ctx.destination);
      osc.onended = () => sounding.delete(osc);
      sounding.add(osc);
      osc.start(at);
      osc.stop(at + 0.07);
    },
    stop() {
      for (const osc of sounding) {
        try {
          osc.stop();
        } catch {
          // まだ始まっていないものは止められないことがある
        }
      }
      sounding.clear();
    },
  };
}

// ---- 数える ----

export interface CountInState {
  /** 数えている拍（1から）。数えていなければ 0 */
  beat: number;
  beats: number;
  /** 今の曲のテンポ（1×のとき） */
  bpm: number;
}

/** 速度に合わせたテンポ。0.75×なら、カウントも0.75倍の速さにする */
export const countBpm = (bpm: number, rate: number) => Math.round(bpm * rate);

export function createCountIn(
  controller: PlayerController,
  makeClicker: () => Clicker | null = webClicker,
) {
  let youtubeId = controller.store.get().youtubeId;
  const store: Store<CountInState> = createStore<CountInState>({
    beat: 0,
    beats: 0,
    bpm: savedBpm(youtubeId),
  });
  let timers: ReturnType<typeof setTimeout>[] = [];
  let clicker: Clicker | null | undefined;

  const cancel = () => {
    for (const timer of timers) clearTimeout(timer);
    timers = [];
    clicker?.stop();
    store.set({ beat: 0, beats: 0 });
  };

  controller.prerollSeconds = () =>
    prerollSetting.get() === 'on' ? Number(prerollSecondsSetting.get()) : 0;

  controller.beforePlay = (reason, done) => {
    // 数えている間にもう一度押したら、やめる（再生もしない）
    if (store.get().beat > 0) {
      cancel();
      return true;
    }
    if (countInSetting.get() !== 'on') return false;
    if (reason === 'loop' && countInEveryLoopSetting.get() !== 'on') return false;
    const beats = Number(countInBeatsSetting.get());
    const interval = 60 / countBpm(store.get().bpm, controller.store.get().rate);
    if (clicker === undefined) clicker = makeClicker();
    clicker?.resume();
    store.set({ beat: 1, beats });
    for (let i = 0; i < beats; i++) {
      clicker?.click(i * interval, i === 0);
      if (i > 0) timers.push(setTimeout(() => store.set({ beat: i + 1 }), i * interval * 1000));
    }
    timers.push(
      setTimeout(
        () => {
          cancel();
          done();
        },
        beats * interval * 1000,
      ),
    );
    return true;
  };

  // 別の動画に移ったら、数えるのをやめ、その曲のテンポを読む
  controller.store.subscribe(() => {
    const id = controller.store.get().youtubeId;
    if (id === youtubeId) return;
    youtubeId = id;
    cancel();
    store.set({ bpm: savedBpm(id) });
  });

  return {
    store,
    cancel,
    setBpm(bpm: number) {
      const value = clampBpm(bpm);
      store.set({ bpm: value });
      if (youtubeId) saveBpm(youtubeId, value);
    },
  };
}

export const countIn = createCountIn(player);

export function useCountIn<R>(select: (state: CountInState) => R): R {
  return useStore(countIn.store, select);
}

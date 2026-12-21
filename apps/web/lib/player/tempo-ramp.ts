import { createStore, useStore, type Store } from '../store';
import { createStoredValue } from '../stored-value';
import { nextRate, player, type PlayerController, type PlayerState } from './controller';
import { ALL_RATES, speedList } from './speed-list';

/** 何周ごとに上げるか */
export const RAMP_EVERY = ['1', '2', '3', '4', '5'] as const;

export const rampEverySetting = createStoredValue('tabtube.ramp.every.v1', RAMP_EVERY, '2');
/** どこまで上げるか。速度の選択肢から選ぶ */
export const rampTargetSetting = createStoredValue('tabtube.ramp.target.v1', ALL_RATES, '1');

/**
 * 実際に使う目標。選択肢から消された速度なら、それ以下でいちばん速い選択肢にする
 * （なければいちばん遅い選択肢）
 */
export function resolveTarget(target: number, rates: readonly number[]): number {
  if (rates.includes(target)) return target;
  return rates.findLast((rate) => rate <= target) ?? rates[0] ?? target;
}

export interface RampState {
  on: boolean;
  /** 今の速度になってから、ループを何周したか */
  laps: number;
}

type Loop = Pick<PlayerState, 'youtubeId' | 'a' | 'b' | 'rate'>;
/** 範囲や速度を手で変えたら、周回を数え直す */
const keyOf = ({ youtubeId, a, b, rate }: Loop) => `${youtubeId}|${a}|${b}|${rate}`;

/**
 * 1周したときの次の状態。速度を上げるなら rate に入れる。
 * 速度の選択肢（rates）の中で1段階ずつ上げ、目標（target）は越えない
 */
export function rampStep(input: {
  laps: number;
  every: number;
  rate: number;
  rates: readonly number[];
  target: number;
}): { laps: number; rate: number | null } {
  const laps = input.laps + 1;
  if (laps < input.every) return { laps, rate: null };
  const next = nextRate(input.rates, input.rate, 1);
  if (next === null || next > input.target) return { laps, rate: null };
  return { laps: 0, rate: next };
}

/** 次に上げる速度。目標に届いていれば null */
export function nextRampRate(
  rate: number,
  rates: readonly number[],
  target: number,
): number | null {
  const next = nextRate(rates, rate, 1);
  return next !== null && next <= target ? next : null;
}

export function createTempoRamp(controller: PlayerController) {
  const store: Store<RampState> = createStore<RampState>({ on: false, laps: 0 });
  let key = '';
  let youtubeId: string | null = null;

  controller.onLoopRestart = () => {
    if (!store.get().on) return;
    const state = controller.store.get();
    const laps = keyOf(state) === key ? store.get().laps : 0;
    const step = rampStep({
      laps,
      every: Number(rampEverySetting.get()),
      rate: state.rate,
      rates: speedList.get(),
      target: resolveTarget(Number(rampTargetSetting.get()), speedList.get()),
    });
    if (step.rate !== null) controller.setRate(step.rate);
    key = keyOf(controller.store.get());
    store.set({ laps: step.laps });
  };

  // 別の動画に移ったら止める。前の曲の設定のまま速度が上がらないように
  controller.store.subscribe(() => {
    const id = controller.store.get().youtubeId;
    if (id === youtubeId) return;
    youtubeId = id;
    store.set({ on: false, laps: 0 });
  });

  return {
    store,
    setOn(on: boolean) {
      key = keyOf(controller.store.get());
      store.set({ on, laps: 0 });
    },
  };
}

export const tempoRamp = createTempoRamp(player);

export function useTempoRamp<R>(select: (state: RampState) => R): R {
  return useStore(tempoRamp.store, select);
}

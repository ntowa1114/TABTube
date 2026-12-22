/**
 * チューナーの音の高さの計算（05 §2-10）。マイクの音は端末の中だけで扱い、ここでは数値だけを見る。
 * 求め方は YIN（自己相関の差分を正規化したもの）。倍音の多い弦の音でも、1オクターブ上と取り違えにくい。
 */

/** 測る範囲。ベースの4弦（E1 = 41.2Hz）を少し下回るところから、ギターの高いフレットまで */
export const MIN_FREQUENCY = 35;
export const MAX_FREQUENCY = 1200;
/** これより小さい音は、鳴っていないとみなす（-40dBFS 前後） */
export const SILENCE_RMS = 0.01;
/** YIN のしきい値。小さいほど厳しく、自信のないときは測らない */
const THRESHOLD = 0.15;

export const A4 = 440;
const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

/** 波形から基本の周波数（Hz）を求める。鳴っていない・はっきりしないときは null */
export function detectPitch(samples: Float32Array, sampleRate: number): number | null {
  let sum = 0;
  for (const s of samples) sum += s * s;
  if (Math.sqrt(sum / samples.length) < SILENCE_RMS) return null;

  const window = Math.floor(samples.length / 2);
  const tauMin = Math.max(2, Math.floor(sampleRate / MAX_FREQUENCY));
  const tauMax = Math.min(window, Math.ceil(sampleRate / MIN_FREQUENCY));
  if (tauMax <= tauMin) return null;

  // 差分関数 d(τ) を、累積平均で正規化する
  const cmnd = new Float32Array(tauMax + 1);
  cmnd[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= tauMax; tau++) {
    let d = 0;
    for (let j = 0; j < window; j++) {
      const diff = samples[j]! - samples[j + tau]!;
      d += diff * diff;
    }
    running += d;
    cmnd[tau] = running === 0 ? 1 : (d * tau) / running;
  }

  // しきい値を下回った最初の谷を選ぶ（最小値をそのまま取ると、低いオクターブに落ちやすい）
  let tau = -1;
  for (let t = tauMin; t <= tauMax; t++) {
    if (cmnd[t]! < THRESHOLD) {
      while (t + 1 <= tauMax && cmnd[t + 1]! < cmnd[t]!) t++;
      tau = t;
      break;
    }
  }
  if (tau < 0) return null;

  // 谷の前後で放物線を当てはめ、1サンプルより細かく求める
  let refined = tau;
  if (tau > 1 && tau < tauMax) {
    const [a, b, c] = [cmnd[tau - 1]!, cmnd[tau]!, cmnd[tau + 1]!];
    const denominator = a - 2 * b + c;
    if (denominator !== 0) refined = tau + (a - c) / (2 * denominator);
  }
  const frequency = sampleRate / refined;
  return frequency >= MIN_FREQUENCY && frequency <= MAX_FREQUENCY ? frequency : null;
}

export type Note = {
  /** 音名（C〜B、シャープで書く） */
  name: (typeof NOTE_NAMES)[number];
  octave: number;
  /** MIDI の番号（A4 = 69） */
  midi: number;
  /** いちばん近い音からのずれ（セント、-50〜+50）。正なら高い */
  cents: number;
};

export function midiOf(frequency: number): number {
  return 69 + 12 * Math.log2(frequency / A4);
}

export function frequencyOf(midi: number): number {
  return A4 * 2 ** ((midi - 69) / 12);
}

export function noteOf(frequency: number): Note {
  const exact = midiOf(frequency);
  const midi = Math.round(exact);
  return {
    name: NOTE_NAMES[((midi % 12) + 12) % 12]!,
    octave: Math.floor(midi / 12) - 1,
    midi,
    cents: Math.round((exact - midi) * 100),
  };
}

export function nameOf(midi: number): string {
  return `${NOTE_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

/** 合っているとみなすずれ（セント） */
export const IN_TUNE_CENTS = 5;

export type TunerInstrument = 'guitar' | 'bass';

/** レギュラーチューニング。低い弦から順に、MIDI の番号 */
export const STRINGS: Record<TunerInstrument, readonly number[]> = {
  guitar: [40, 45, 50, 55, 59, 64], // E2 A2 D3 G3 B3 E4
  bass: [28, 33, 38, 43], // E1 A1 D2 G2
};

/** 鳴っている音が、どの弦の音か（半音より離れていれば null） */
export function stringOf(note: Note, instrument: TunerInstrument): number | null {
  const index = STRINGS[instrument].indexOf(note.midi);
  return index < 0 ? null : index;
}

/** 測った値のぶれを抑える。直近の値の中央値を使う */
export function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

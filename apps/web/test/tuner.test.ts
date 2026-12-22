import { describe, expect, it } from 'vitest';
import {
  detectPitch,
  frequencyOf,
  median,
  nameOf,
  noteOf,
  stringOf,
  STRINGS,
} from '@/lib/tuner/pitch';

const RATE = 48000;
const SIZE = 4096;

/** 弦の音に近い波形（倍音を重ね、2倍音を基音より強くする） */
function pluck(frequency: number, amplitude = 0.3): Float32Array {
  const out = new Float32Array(SIZE);
  const partials = [0.6, 1, 0.5, 0.3, 0.2];
  for (let i = 0; i < SIZE; i++) {
    const t = i / RATE;
    let v = 0;
    partials.forEach((gain, k) => {
      v += gain * Math.sin(2 * Math.PI * frequency * (k + 1) * t + k);
    });
    out[i] = (v / 2.6) * amplitude;
  }
  return out;
}

function noise(amplitude: number): Float32Array {
  let seed = 1;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  return Float32Array.from({ length: SIZE }, () => random() * amplitude);
}

const cents = (measured: number, expected: number) => 1200 * Math.log2(measured / expected);

describe('detectPitch', () => {
  it.each([
    ['ベースの4弦 E1', 41.2],
    ['ベースの1弦 G2', 98],
    ['ギターの6弦 E2', 82.41],
    ['ギターの3弦 G3', 196],
    ['ギターの1弦 E4', 329.63],
    ['ギターの高いフレット A5', 880],
  ])('%s（%fHz）を、2セント以内で求める', (_, frequency) => {
    const measured = detectPitch(pluck(frequency), RATE);
    expect(measured).not.toBeNull();
    expect(Math.abs(cents(measured!, frequency))).toBeLessThan(2);
  });

  it('2倍音が強くても、1オクターブ上と取り違えない', () => {
    const measured = detectPitch(pluck(110), RATE)!;
    expect(noteOf(measured).name).toBe('A');
    expect(noteOf(measured).octave).toBe(2);
  });

  it('小さい音や雑音だけのときは測らない', () => {
    expect(detectPitch(new Float32Array(SIZE), RATE)).toBeNull();
    expect(detectPitch(pluck(110, 0.005), RATE)).toBeNull();
    expect(detectPitch(noise(0.3), RATE)).toBeNull();
  });
});

describe('音名とずれ', () => {
  it('A4 = 440Hz を基準に、音名・オクターブ・セントを出す', () => {
    expect(noteOf(440)).toEqual({ name: 'A', octave: 4, midi: 69, cents: 0 });
    expect(noteOf(82.41)).toMatchObject({ name: 'E', octave: 2, cents: 0 });
    // 少し高い・低い
    expect(noteOf(frequencyOf(69.1)).cents).toBe(10);
    expect(noteOf(frequencyOf(68.8))).toMatchObject({ name: 'A', cents: -20 });
    // 半分を超えたら隣の音
    expect(noteOf(frequencyOf(69.6))).toMatchObject({ name: 'A#', cents: -40 });
  });

  it('弦の番号を、ギターとベースのレギュラーチューニングで返す', () => {
    expect(STRINGS.guitar.map(nameOf)).toEqual(['E2', 'A2', 'D3', 'G3', 'B3', 'E4']);
    expect(STRINGS.bass.map(nameOf)).toEqual(['E1', 'A1', 'D2', 'G2']);
    expect(stringOf(noteOf(110), 'guitar')).toBe(1);
    expect(stringOf(noteOf(41.2), 'bass')).toBe(0);
    expect(stringOf(noteOf(440), 'guitar')).toBeNull();
  });

  it('中央値でぶれを抑える', () => {
    expect(median([1, 9, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });
});

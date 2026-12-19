import { MIN_LOOP_LENGTH_SEC } from '@tabtube/shared';

export type Point = 'a' | 'b';

export interface AbPoints {
  a: number | null;
  b: number | null;
}

export const round1 = (sec: number) => Math.round(sec * 10) / 10;

/** その点が動ける範囲。もう片方の点とは 0.1秒以上あける */
export function pointRange(points: AbPoints, point: Point, duration: number): [number, number] {
  const end = duration > 0 ? round1(duration) : Infinity;
  if (point === 'a') {
    return [0, points.b === null ? end : round1(points.b - MIN_LOOP_LENGTH_SEC)];
  }
  return [points.a === null ? 0 : round1(points.a + MIN_LOOP_LENGTH_SEC), end];
}

/** 動画の端では止める。もう片方の点を越えるときは null（「B点はA点より後にしてください」） */
export function resolvePoint(
  points: AbPoints,
  point: Point,
  sec: number,
  duration: number,
): number | null {
  const [, end] = pointRange({ a: null, b: null }, point, duration);
  const value = round1(Math.min(Math.max(sec, 0), end));
  const [min, max] = pointRange(points, point, duration);
  return value < min || value > max ? null : value;
}

/** ドラッグ用。越えそうなときは、ぎりぎりの位置で止める */
export function clampPoint(points: AbPoints, point: Point, sec: number, duration: number): number {
  const [min, max] = pointRange(points, point, duration);
  return round1(Math.min(Math.max(sec, min), max));
}

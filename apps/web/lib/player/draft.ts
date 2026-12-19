interface Section {
  loopId: string;
  startSec: number;
  endSec: number;
}

export type Draft<T extends Section = Section> =
  /** 片方だけ決めた。next は次に決める点 */
  | { kind: 'half'; next: 'a' | 'b' }
  | { kind: 'new'; a: number; b: number }
  /** 呼び出した区間から A・B を動かした */
  | { kind: 'changed'; a: number; b: number; loop: T };

/** 0.1秒単位で同じ時刻か */
export const same = (x: number, y: number) => Math.abs(x - y) < 0.05;

/** まだ保存していない A-B（下書き）。loops が undefined の間は、保存済みかどうかがまだわからない */
export function draftOf<T extends Section>(
  points: { a: number | null; b: number | null; loopId: string | null },
  loops: readonly T[] | undefined,
): Draft<T> | null {
  const { a, b, loopId } = points;
  if (a === null && b === null) return null;
  if (a === null || b === null) return { kind: 'half', next: a === null ? 'a' : 'b' };
  if (loopId !== null) {
    if (!loops) return null;
    const loop = loops.find((l) => l.loopId === loopId);
    if (loop) {
      const saved = same(loop.startSec, a) && same(loop.endSec, b);
      return saved ? null : { kind: 'changed', a, b, loop };
    }
  }
  return { kind: 'new', a, b };
}

/** 目盛りの間隔。長い動画では間引く */
export function tickStep(duration: number, width: number): number {
  const steps = [10, 30, 60, 120, 300, 600, 1800, 3600];
  const room = Math.max(2, Math.floor(width / 72));
  // 短い動画でも、1分ごとより細かくするのは2分未満のときだけ
  const from = duration < 120 ? 0 : 2;
  return steps.slice(from).find((step) => duration / step <= room) ?? 3600;
}

/** 途中の目盛り。両端（0:00 と全体の長さ）は別に出すので、近すぎるものは省く */
export function ticks(duration: number, width: number): number[] {
  if (duration <= 0 || width <= 0) return [];
  const step = tickStep(duration, width);
  const result: number[] = [];
  for (let t = step; t < duration; t += step) {
    const x = (t / duration) * width;
    if (x > 44 && width - x > 60) result.push(t);
  }
  return result;
}

const SECTION_COLORS = 5;

/** 区間ごとの色（globals.css の --tt-section-*）。並べ替えても変わらないよう、作った順に割り当てる */
export function sectionColors(loops: readonly { loopId: string }[]): Map<string, string> {
  const ids = loops.map((l) => l.loopId).sort();
  return new Map(ids.map((id, i) => [id, `var(--tt-section-${(i % SECTION_COLORS) + 1})`]));
}

export interface LabelBox {
  left: number;
  width: number;
  row: 0 | 1;
  /** 重なるので番号だけにする */
  short: boolean;
}

/** 12px の文字のおおよその幅（全角12px、半角7px） */
const textWidth = (text: string) =>
  [...text].reduce((sum, c) => sum + (c.charCodeAt(0) < 0x100 ? 7 : 12), 0);

/** 区間ラベルを並べる。重なれば2段目、それでも重なれば番号だけ */
export function placeLabels(
  loops: readonly { startSec: number; name: string }[],
  duration: number,
  width: number,
): LabelBox[] {
  const ends = [-Infinity, -Infinity];
  const boxes: LabelBox[] = [];
  const order = loops.map((_, i) => i).sort((x, y) => loops[x]!.startSec - loops[y]!.startSec);
  for (const i of order) {
    const { startSec, name } = loops[i]!;
    const x = duration > 0 ? Math.min(1, startSec / duration) * width : 0;
    const number = textWidth(String(i + 1));
    const full = Math.min(160, number + textWidth(name) + 22);
    const fit = (w: number) => Math.max(0, Math.min(x, width - w));
    const free = (w: number) => ends.findIndex((end) => fit(w) >= end + 4);
    const short = free(full) === -1;
    const boxWidth = short ? number + 16 : full;
    const found = free(boxWidth);
    const row = (found === -1 ? (ends[0]! <= ends[1]! ? 0 : 1) : found) as 0 | 1;
    const left = fit(boxWidth);
    ends[row] = left + boxWidth;
    boxes[i] = { left, width: boxWidth, row, short };
  }
  return boxes;
}

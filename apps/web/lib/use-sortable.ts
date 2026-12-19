import { generateKeyBetween } from 'fractional-indexing';
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

/** from 番目を to 番目へ動かしたときの並び順の値。前後の間に入る文字列を作る */
export function movedPos(items: readonly { pos: string }[], from: number, to: number): string {
  const rest = items.filter((_, i) => i !== from);
  return generateKeyBetween(rest[to - 1]?.pos ?? null, rest[to]?.pos ?? null);
}

/** 画面の端に近いところまで引いたら、ページを動かす（長い一覧用） */
function scrollNearEdge(clientY: number) {
  const step = clientY < 100 ? -14 : clientY > window.innerHeight - 120 ? 14 : 0;
  if (step) window.scrollBy({ top: step, behavior: 'instant' });
}

export interface GripProps {
  onPointerDown: (e: PointerEvent<HTMLButtonElement>) => void;
  onPointerMove: (e: PointerEvent) => void;
  onPointerUp: () => void;
  onPointerCancel: () => void;
  onKeyDown: (e: KeyboardEvent) => void;
}

/** つまみのドラッグか上下キーで並べ替える一覧。order の順に描き、grip をつまみに渡す */
export function useSortable<T extends { pos: string }>(
  items: readonly T[],
  onMove: (item: T, pos: string) => void,
  { scroll = false }: { scroll?: boolean } = {},
) {
  const listRef = useRef<HTMLOListElement>(null);
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null);
  const order = items.map((item, index) => ({ item, index, dragging: drag?.from === index }));
  if (drag) order.splice(drag.to, 0, ...order.splice(drag.from, 1));

  const move = (from: number, to: number) => {
    if (from === to || to < 0 || to >= items.length) return;
    onMove(items[from]!, movedPos(items, from, to));
  };
  const indexAt = (clientY: number) => {
    const rows = Array.from(listRef.current?.children ?? []);
    const found = rows.findIndex((row) => clientY < row.getBoundingClientRect().bottom);
    return found === -1 ? rows.length - 1 : found;
  };
  const grip = (index: number): GripProps => ({
    onPointerDown: (e) => {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      setDrag({ from: index, to: index });
    },
    onPointerMove: (e) => {
      if (!drag) return;
      if (scroll) scrollNearEdge(e.clientY);
      setDrag({ ...drag, to: indexAt(e.clientY) });
    },
    onPointerUp: () => {
      if (drag) move(drag.from, drag.to);
      setDrag(null);
    },
    onPointerCancel: () => setDrag(null),
    onKeyDown: (e) => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      move(index, index + (e.key === 'ArrowUp' ? -1 : 1));
    },
  });
  return { listRef, order, grip };
}

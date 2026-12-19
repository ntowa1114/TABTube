import { expect, it } from 'vitest';
import { movedPos } from '@/components/player/SectionsPanel';

it('並べ替えた位置の前後に入る値を作る', () => {
  const loops = ['a0', 'a1', 'a2'].map((pos) => ({ pos }));
  expect(movedPos(loops, 2, 0) < 'a0').toBe(true);
  expect(movedPos(loops, 0, 2) > 'a2').toBe(true);
  const middle = movedPos(loops, 0, 1);
  expect(middle > 'a1' && middle < 'a2').toBe(true);
});

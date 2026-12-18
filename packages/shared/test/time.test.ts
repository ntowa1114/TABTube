import { describe, expect, it } from 'vitest';
import { formatTime, parseTime } from '../src';

describe('formatTime', () => {
  it.each([
    [0, '0:00.0'],
    [83.4, '1:23.4'],
    [723, '12:03.0'],
    [3723.4, '1:02:03.4'],
    [83.49, '1:23.4'], // 四捨五入しない
    [2.3, '0:02.3'], // 浮動小数点の誤差で 0:02.2 にならない
    [59.99, '0:59.9'],
    [-5, '0:00.0'],
    [Number.NaN, '0:00.0'],
  ])('%s → %s', (sec, expected) => {
    expect(formatTime(sec)).toBe(expected);
  });

  it('小数なし', () => {
    expect(formatTime(298.9, false)).toBe('4:58');
    expect(formatTime(3723.4, false)).toBe('1:02:03');
  });
});

describe('parseTime', () => {
  it.each([
    ['1:12.0', 72],
    ['1:12', 72],
    ['72', 72],
    ['72.5', 72.5],
    ['1:02:03.4', 3723.4],
    [' 0:05 ', 5],
    ['１：１２．５', 72.5], // 全角
  ])('%s → %s', (input, expected) => {
    expect(parseTime(input)).toBe(expected);
  });

  it.each(['', 'abc', '1:60', '1:60:00', '1:2:3:4', '-1', '1:', ':12', '1.2.3', '1:12.'])(
    '%s は null',
    (input) => {
      expect(parseTime(input)).toBeNull();
    },
  );

  it('formatTime の結果を元に戻せる', () => {
    for (const sec of [0, 0.1, 83.4, 723, 3723.4]) {
      expect(parseTime(formatTime(sec))).toBe(sec);
    }
  });
});

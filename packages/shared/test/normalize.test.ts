import { describe, expect, it } from 'vitest';
import { normalize, tokenize, toInstrument } from '../src';

describe('normalize', () => {
  it.each([
    ['ＹＯＡＳＯＢＩ', 'yoasobi'], // 全角 → 半角、小文字
    ['ヨネヅ ケンシ', 'よねづけんし'], // カタカナ → ひらがな、空白を削除
    ['ﾏﾘｰｺﾞｰﾙﾄﾞ', 'まりーごーるど'], // 半角カナ
    ['Mrs. GREEN APPLE', 'mrsgreenapple'], // 記号を削除
    ['夜に駆ける!', '夜に駆ける'],
    ['', ''],
  ])('%s → %s', (input, expected) => {
    expect(normalize(input)).toBe(expected);
  });
});

describe('tokenize', () => {
  it('全角スペースでも分ける', () => {
    expect(tokenize('マリーゴールド　ベース')).toEqual(['まりーごーるど', 'べーす']);
  });

  it('空の単語を捨てる', () => {
    expect(tokenize('  ! a  ')).toEqual(['a']);
  });
});

describe('toInstrument', () => {
  it.each([
    ['ギター', 'guitar'],
    ['Guitar', 'guitar'],
    ['ベース', 'bass'],
    ['ＢＡＳＳ', 'bass'],
    ['drum', 'drums'],
    ['ピアノ', 'keyboard'],
    ['その他', 'other'],
    ['べーす', 'bass'],
    ['ボーカル', null],
    ['', null],
  ])('%s → %s', (word, expected) => {
    expect(toInstrument(word)).toBe(expected);
  });
});

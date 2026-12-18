import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  rememberLogin,
  safeReturnTo,
  takePendingAction,
  takeReturnTo,
} from '@/lib/auth/pending-action';

afterEach(() => vi.useRealTimers());

describe('safeReturnTo', () => {
  it('同じサイトのパスだけを通す', () => {
    expect(safeReturnTo('/watch/?v=abc&i=bass')).toBe('/watch/?v=abc&i=bass');
    expect(safeReturnTo('//evil.example/')).toBeNull();
    expect(safeReturnTo('/\\evil.example/')).toBeNull();
    expect(safeReturnTo('https://evil.example/')).toBeNull();
    expect(safeReturnTo('javascript:alert(1)')).toBeNull();
    expect(safeReturnTo(null)).toBeNull();
  });

  it('ログインの戻り先のページには戻らない', () => {
    expect(safeReturnTo('/auth/callback/?code=x')).toBeNull();
  });
});

describe('ログイン前の操作', () => {
  const action = { type: 'toggleFavorite', youtubeId: 'dQw4w9WgXcQ' } as const;

  it('種類が合うときに1回だけ取り出せる', () => {
    rememberLogin('/search/?q=a', action);
    expect(takePendingAction('report')).toBeNull();
    expect(takePendingAction('toggleFavorite')).toEqual(action);
    expect(takePendingAction('toggleFavorite')).toBeNull();
    expect(takeReturnTo()).toBe('/search/?q=a');
    expect(takeReturnTo()).toBeNull();
  });

  it('操作なしでログインし直すと、前の操作は消える', () => {
    rememberLogin('/home/', action);
    rememberLogin('/home/');
    expect(takePendingAction('toggleFavorite')).toBeNull();
  });

  it('10分を過ぎたものは実行しない', () => {
    vi.useFakeTimers();
    rememberLogin('/home/', action);
    vi.advanceTimersByTime(10 * 60 * 1000 + 1);
    expect(takePendingAction('toggleFavorite')).toBeNull();
  });
});

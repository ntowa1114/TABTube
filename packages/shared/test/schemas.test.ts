import { describe, expect, it } from 'vitest';
import {
  catalogSchema,
  createLoopSchema,
  createVideoSchema,
  guestHistorySchema,
  instrumentsSchema,
  updateLoopSchema,
  updatePlaylistSchema,
} from '../src';

const ID = 'dQw4w9WgXcQ';
const ULID = '01JFZ8Q5V7X3K9M2N4P6R8T0W1';

describe('instrumentsSchema', () => {
  it('1〜5個、重複なし', () => {
    expect(instrumentsSchema.safeParse(['guitar', 'bass']).success).toBe(true);
    expect(instrumentsSchema.safeParse([]).success).toBe(false);
    expect(instrumentsSchema.safeParse(['guitar', 'guitar']).success).toBe(false);
    expect(instrumentsSchema.safeParse(['vocal']).success).toBe(false);
  });
});

describe('createVideoSchema', () => {
  it('既存のアーティスト', () => {
    const r = createVideoSchema.safeParse({
      youtubeId: ID,
      songTitle: '  Lemon ',
      artist: { id: ULID },
      instruments: ['guitar'],
    });
    expect(r.success && r.data.songTitle).toBe('Lemon');
  });

  it('新しいアーティスト', () => {
    expect(
      createVideoSchema.safeParse({
        youtubeId: ID,
        songTitle: 'Lemon',
        artist: { name: '米津玄師', kana: 'よねづけんし', aliases: ['Kenshi Yonezu'] },
        instruments: ['bass'],
      }).success,
    ).toBe(true);
  });

  it('曲名は1〜100文字、ID は11文字', () => {
    const base = { youtubeId: ID, songTitle: 'a', artist: { id: ULID }, instruments: ['guitar'] };
    expect(createVideoSchema.safeParse({ ...base, songTitle: '   ' }).success).toBe(false);
    expect(createVideoSchema.safeParse({ ...base, songTitle: 'a'.repeat(101) }).success).toBe(
      false,
    );
    expect(createVideoSchema.safeParse({ ...base, youtubeId: 'abc' }).success).toBe(false);
  });
});

describe('区間', () => {
  it('B点はA点より0.1秒以上後', () => {
    const base = { youtubeId: ID, startSec: 72 };
    expect(createLoopSchema.safeParse({ ...base, endSec: 72.1 }).success).toBe(true);
    expect(createLoopSchema.safeParse({ ...base, endSec: 72.05 }).success).toBe(false);
    expect(createLoopSchema.safeParse({ ...base, endSec: 60 }).success).toBe(false);
  });

  it('名前とメモの既定値は空文字', () => {
    const r = createLoopSchema.parse({ youtubeId: ID, startSec: 1, endSec: 2 });
    expect(r).toMatchObject({ name: '', memo: '' });
  });

  it('編集は1項目以上。時刻を両方送るときは範囲を確かめる', () => {
    expect(updateLoopSchema.safeParse({}).success).toBe(false);
    expect(updateLoopSchema.safeParse({ name: 'サビ' }).success).toBe(true);
    expect(updateLoopSchema.safeParse({ startSec: 5, endSec: 4 }).success).toBe(false);
  });
});

it('プレイリストの編集は1項目以上', () => {
  expect(updatePlaylistSchema.safeParse({}).success).toBe(false);
  expect(updatePlaylistSchema.safeParse({ visibility: 'link' }).success).toBe(true);
});

it('未ログインの履歴は最大50件', () => {
  const entry = {
    youtubeId: ID,
    instrument: 'guitar',
    openedAt: '2026-12-18T12:00:00.000+09:00',
    positionSec: 83.4,
  };
  expect(guestHistorySchema.safeParse([entry]).success).toBe(true);
  expect(guestHistorySchema.safeParse(Array(51).fill(entry)).success).toBe(false);
});

it('catalogSchema', () => {
  expect(
    catalogSchema.safeParse({
      v: 1,
      generatedAt: '2026-12-18T03:00:00Z',
      artists: [{ id: ULID, name: 'あいみょん', norm: 'あいみょん' }],
      videos: [
        {
          id: ID,
          t: 'マリーゴールド',
          a: ULID,
          i: ['guitar', 'bass'],
          f: 3,
          d: 298,
          c: '2026-12-18T03:00:00Z',
          n: 'まりーごーるどあいみょん',
        },
      ],
    }).success,
  ).toBe(true);
});

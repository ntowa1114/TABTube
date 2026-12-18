import { describe, expect, it } from 'vitest';
import { parseCsv, toCsv } from '../src/csv';
import { deterministicUlid } from '../src/ids';
import { artistNameItems, videoItem } from '../src/items';
import { boundedLevenshtein, similarPairs } from '../src/similar';
import { mapInstrument, mergeDecisionKey, transform, type SourceRow } from '../src/transform';

let n = 0;
const row = (over: Partial<SourceRow>): SourceRow => ({
  id: ++n,
  youtube_id: 'aaaaaaaaaaa',
  title: '曲',
  artist_name: 'アーティスト',
  instrument: 'ギター',
  created_at: '2026-05-01T00:00:00.000Z',
  ...over,
});

describe('transform', () => {
  it('youtube_id でまとめ、楽器を合わせ、曲名は最も新しい行、登録日時は最も古い行', () => {
    const r = transform([
      row({ title: '古い曲名', created_at: '2026-04-01T00:00:00.000Z' }),
      row({ title: '新しい曲名', instrument: 'ベース', created_at: '2026-05-01T00:00:00.000Z' }),
    ]);
    expect(r.videos).toEqual([
      expect.objectContaining({
        youtubeId: 'aaaaaaaaaaa',
        songTitle: '新しい曲名',
        instruments: ['guitar', 'bass'],
        createdAt: '2026-04-01T00:00:00.000Z',
      }),
    ]);
    expect(r.titleConflicts).toEqual([
      expect.objectContaining({ chosenTitle: '新しい曲名', otherTitles: '古い曲名' }),
    ]);
  });

  it('楽器の表記ゆれを直し、それ以外は other として出す', () => {
    expect(['ギター', 'Guitar', 'guitar', ' ベース ', 'Bass'].map(mapInstrument)).toEqual([
      'guitar',
      'guitar',
      'guitar',
      'bass',
      'bass',
    ]);
    const r = transform([row({ instrument: 'ドラム' })]);
    expect(r.videos[0]!.instruments).toEqual(['other']);
    expect(r.otherInstruments).toHaveLength(1);
  });

  it('正規化して同じアーティストは1人に。表記は多い方', () => {
    const r = transform([
      row({ youtube_id: 'v0000000001', title: 'ただ君に晴れ', artist_name: 'ヨルシカ' }),
      row({ youtube_id: 'v0000000002', title: '言って。', artist_name: 'ヨルシカ' }),
      row({ youtube_id: 'v0000000003', title: '春泥棒', artist_name: 'ﾖﾙｼｶ' }),
    ]);
    expect(r.artists).toHaveLength(1);
    expect(r.artists[0]).toMatchObject({ name: 'ヨルシカ', videoCount: 3, aliases: [] });
    expect(new Set(r.videos.map((v) => v.artistId)).size).toBe(1);
  });

  it('似ている名前は候補に出し、yes と書いたものだけまとめる（動画の多い方に）', () => {
    const rows = [
      row({ youtube_id: 'v0000000001', title: '完全感覚Dreamer', artist_name: 'ONE OK ROCK' }),
      row({ youtube_id: 'v0000000002', title: 'The Beginning', artist_name: 'ONE OK ROCK' }),
      row({ youtube_id: 'v0000000003', title: 'Wherever you are', artist_name: 'ONE OK ROCKS' }),
      row({ youtube_id: 'v0000000004', title: 'マリーゴールド', artist_name: 'あいみょん' }),
    ];
    const first = transform(rows);
    expect(first.mergeCandidates).toEqual([
      expect.objectContaining({
        aName: 'ONE OK ROCK',
        bName: 'ONE OK ROCKS',
        distance: 1,
        merge: '',
      }),
    ]);
    expect(first.artists).toHaveLength(3);

    const decisions = new Map([[mergeDecisionKey('oneokrock', 'oneokrocks'), true]]);
    const second = transform(rows, { mergeDecisions: decisions });
    expect(second.artists).toHaveLength(2);
    const one = second.artists.find((a) => a.name === 'ONE OK ROCK')!;
    expect(one).toMatchObject({ aliases: ['ONE OK ROCKS'], videoCount: 3 });
    expect(second.mergeCandidates[0]!.merge).toBe('yes');
    // 何度実行しても同じ ID
    expect(transform(rows, { mergeDecisions: decisions }).artists.map((a) => a.artistId)).toEqual(
      second.artists.map((a) => a.artistId),
    );
  });
});

describe('似ている名前', () => {
  it('編集距離（打ち切りあり）', () => {
    expect(boundedLevenshtein('kitten', 'sitting', 3)).toBe(3);
    expect(boundedLevenshtein('kitten', 'sitting', 2)).toBe(3);
    expect(boundedLevenshtein('abc', 'abc', 2)).toBe(0);
  });

  it('短い名前は候補にしない', () => {
    expect(similarPairs(['ado', 'adu', 'yoasobi', 'yoasob1'])).toEqual([
      { a: 'yoasob1', b: 'yoasobi', distance: 1 },
    ]);
  });
});

describe('その他', () => {
  it('決まった ULID', () => {
    const id = deterministicUlid('artist:x', Date.parse('2026-05-01T00:00:00Z'));
    expect(id).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
    expect(deterministicUlid('artist:x', Date.parse('2026-05-01T00:00:00Z'))).toBe(id);
    expect(deterministicUlid('artist:y', Date.parse('2026-05-01T00:00:00Z'))).not.toBe(id);
  });

  it('CSV は引用符・カンマ・改行を含む値を往復できる', () => {
    const rows = [
      { a: 'x,"y"', b: '改行\nあり' },
      { a: '', b: 'z' },
    ];
    expect(parseCsv(toCsv(rows, ['a', 'b']))).toEqual(rows);
  });

  it('見られない動画は unavailable、名前の索引は正規化して重複なし', () => {
    const v = {
      youtubeId: 'aaaaaaaaaaa',
      songTitle: 'Lemon',
      artistId: 'A',
      instruments: ['guitar' as const],
      createdAt: '2026-05-01T00:00:00.000Z',
    };
    expect(
      videoItem(v, { ytTitle: 't', ytChannel: 'c', unavailable: 'private' }, 'now'),
    ).toMatchObject({ status: 'unavailable', createdBy: 'migration' });
    expect(videoItem(v, undefined, 'now').status).toBe('unavailable');
    expect(
      videoItem(v, { ytTitle: 't', ytChannel: 'c', ytDurationSec: 3, unavailable: null }, 'now'),
    ).toMatchObject({ status: 'active', ytDurationSec: 3 });
    expect(videoItem(v, undefined, 'now')).not.toHaveProperty('GSI1PK');
    expect(
      artistNameItems({
        artistId: 'A',
        name: 'ヨルシカ',
        nameNorm: 'よるしか',
        aliases: ['ﾖﾙｼｶ', 'Yorushika'],
        createdAt: '',
        videoCount: 1,
      }).map((i) => i.PK),
    ).toEqual(['ARTISTNAME#よるしか', 'ARTISTNAME#yorushika']);
  });
});

describe('旧データの崩れを直す', () => {
  it('アーティスト名の付け足しを取り、パートは曲名の後ろへ', () => {
    const r = transform([
      row({ youtube_id: 'v0000000001', title: 'HENT', artist_name: 'ENTHベース弾いてみた' }),
      row({ youtube_id: 'v0000000002', title: 'アトムの子', artist_name: '山下達郎 (Guitar' }),
      row({ youtube_id: 'v0000000003', title: 'AS ONE', artist_name: 'UVERworld Gt1' }),
      row({ youtube_id: 'v0000000004', title: 'きらり', artist_name: '藤井風 ソロギターカバー' }),
    ]);
    expect(r.artists.map((a) => a.name).sort()).toEqual([
      'ENTH',
      'UVERworld',
      '山下達郎',
      '藤井風',
    ]);
    expect(r.videos.find((v) => v.youtubeId === 'v0000000003')!.songTitle).toBe('AS ONE (Gt1)');
    expect(r.nameFixes).toHaveLength(4);
  });

  it('CSV で書き換えた名前を使う（元のままなら直さない）', () => {
    const r = transform([row({ artist_name: 'ENTHベース弾いてみた' })], {
      nameFixes: new Map([['ENTHベース弾いてみた', { name: 'ENTHベース弾いてみた', part: null }]]),
    });
    expect(r.artists[0]!.name).toBe('ENTHベース弾いてみた');
  });

  it('曲名が他の動画のアーティスト名なら入れ替える。no と書いたものはそのまま', () => {
    const rows = [
      row({
        youtube_id: 'v0000000001',
        title: '死にたくなったら会いにきて',
        artist_name: 'Blue Mash',
      }),
      row({ youtube_id: 'v0000000002', title: 'Blue Mash', artist_name: '2002' }),
    ];
    const r = transform(rows);
    expect(r.swapCandidates).toEqual([
      expect.objectContaining({ youtubeId: 'v0000000002', suggested: 'yes', swap: '' }),
    ]);
    expect(r.videos.find((v) => v.youtubeId === 'v0000000002')!.songTitle).toBe('2002');
    expect(r.artists.map((a) => a.name)).toEqual(['Blue Mash']);
    expect(r.videos.filter((v) => v.songTitle === 'Blue Mash')).toEqual([]);

    const kept = transform(rows, { swapDecisions: new Map([['v0000000002', false]]) });
    expect(kept.artists).toHaveLength(2);
  });

  it('決めきれないものは、同じチャンネルで多かった向きに合わせる', () => {
    const rows = [
      // 相手が多いので入れ替えると決まる（チャンネル A は入れ替えが多数派）
      row({ youtube_id: 'v0000000001', title: 'WANIMA', artist_name: '月の傍で' }),
      row({ youtube_id: 'v0000000002', title: 'WANIMA', artist_name: 'Milk' }),
      // 1対1で決めきれない
      row({ youtube_id: 'v0000000003', title: 'G-FREAK FACTORY', artist_name: '日はまだ高く' }),
      row({ youtube_id: 'v0000000004', title: '向日葵', artist_name: 'Age Factory' }),
    ];
    const channels = new Map([
      ['v0000000001', 'A'],
      ['v0000000002', 'A'],
      ['v0000000003', 'A'],
      ['v0000000004', 'B'],
    ]);
    const r = transform(rows, { ytChannels: channels });
    const byId = new Map(r.videos.map((v) => [v.youtubeId, v]));
    expect(byId.get('v0000000003')!.songTitle).toBe('日はまだ高く');
    // チャンネル B には入れ替えがないので、そのまま
    expect(byId.get('v0000000004')!.songTitle).toBe('向日葵');
  });
});

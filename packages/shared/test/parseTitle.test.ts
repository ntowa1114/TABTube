import { describe, expect, it } from 'vitest';
import { extractInstruments, isTabTitle, parseTitle } from '../src';

describe('parseTitle：旧 import_videos.js の形式（【TAB譜】曲名/アーティスト名【楽器】）', () => {
  it('ギター', () => {
    expect(parseTitle('【TAB譜】マリーゴールド/あいみょん【ギター】')).toEqual({
      songTitle: 'マリーゴールド',
      artistName: 'あいみょん',
      instruments: ['guitar'],
    });
  });

  it('全角スラッシュと、ギター・ベース両方', () => {
    expect(parseTitle('【TAB譜】マリーゴールド／あいみょん【ギター・ベース】')).toEqual({
      songTitle: 'マリーゴールド',
      artistName: 'あいみょん',
      instruments: ['guitar', 'bass'],
    });
  });
});

describe('parseTitle：旧 import_videos_flex.js の形式', () => {
  it('アーティスト「曲名」', () => {
    expect(parseTitle('【TAB】米津玄師「Lemon」ベース')).toEqual({
      songTitle: 'Lemon',
      artistName: '米津玄師',
      instruments: ['bass'],
    });
  });

  it('曲名 / アーティスト ＋ 後ろの余計な語', () => {
    expect(parseTitle('【ベースTAB】 夜に駆ける / YOASOBI bass cover')).toEqual({
      songTitle: '夜に駆ける',
      artistName: 'YOASOBI',
      instruments: ['bass'],
    });
  });

  it('日本語のアーティスト名の後ろの英語表記を削る', () => {
    expect(parseTitle('【TABS】Lemon / 米津玄師 Kenshi Yonezu【Guitar】')).toEqual({
      songTitle: 'Lemon',
      artistName: '米津玄師',
      instruments: ['guitar'],
    });
  });

  it('「弾いてみた」などの語より後ろを削る', () => {
    expect(parseTitle('【TAB譜付】怪獣の花唄 / Vaundy ギター 弾いてみた')).toEqual({
      songTitle: '怪獣の花唄',
      artistName: 'Vaundy',
      instruments: ['guitar'],
    });
  });

  it('スラッシュが鍵括弧より前なら、スラッシュで分ける', () => {
    expect(parseTitle('【TAB】ドライフラワー / 優里「弾いてみた」【ギター】')).toMatchObject({
      songTitle: 'ドライフラワー',
    });
  });

  it('鍵括弧がスラッシュより前なら、アーティスト「曲名」として扱う', () => {
    expect(parseTitle('【TAB】ずっと真夜中でいいのに。「秒針を噛む」 / ベース')).toMatchObject({
      songTitle: '秒針を噛む',
      artistName: 'ずっと真夜中でいいのに。',
    });
  });
});

describe('parseTitle：旧 import_videos_flex_rev.js の形式', () => {
  it('アーティスト / 曲名（slashOrder: artist-song）', () => {
    expect(
      parseTitle('【TAB譜】YOASOBI / アイドル【ベース】', { slashOrder: 'artist-song' }),
    ).toEqual({ songTitle: 'アイドル', artistName: 'YOASOBI', instruments: ['bass'] });
  });

  it('アーティスト - 曲名', () => {
    expect(parseTitle('【Bass TAB】 Muse - Hysteria')).toEqual({
      songTitle: 'Hysteria',
      artistName: 'Muse',
      instruments: ['bass'],
    });
  });

  it('アーティスト「曲名」は順番の指定に関係なく同じ', () => {
    expect(parseTitle('【TAB】米津玄師「Lemon」ベース', { slashOrder: 'artist-song' })).toEqual(
      parseTitle('【TAB】米津玄師「Lemon」ベース'),
    );
  });
});

describe('parseTitle：既存のアーティストで順番を決める', () => {
  const known = new Set(['YOASOBI', 'Muse']);
  const isKnownArtist = (name: string) => known.has(name);

  it('左が既存のアーティストなら アーティスト / 曲名', () => {
    expect(parseTitle('【TAB】YOASOBI / アイドル【ギター】', { isKnownArtist })).toMatchObject({
      songTitle: 'アイドル',
      artistName: 'YOASOBI',
    });
  });

  it('右が既存のアーティストなら 曲名 / アーティスト（slashOrder より優先）', () => {
    expect(
      parseTitle('【TAB】アイドル / YOASOBI【ギター】', {
        isKnownArtist,
        slashOrder: 'artist-song',
      }),
    ).toMatchObject({ songTitle: 'アイドル', artistName: 'YOASOBI' });
  });

  it('ハイフンでも右が既存なら 曲名 - アーティスト', () => {
    expect(parseTitle('【TAB】Hysteria - Muse', { isKnownArtist })).toMatchObject({
      songTitle: 'Hysteria',
      artistName: 'Muse',
    });
  });
});

describe('parseTitle：『』で囲む形と、ハイフンの順番', () => {
  it('全体が『』で囲まれていれば、囲みの中を解析する（括弧は曲名・アーティストに残さない）', () => {
    expect(parseTitle('【TAB譜】『Security Blanket - Puffy』【Guitar TAB】')).toEqual({
      songTitle: 'Puffy',
      artistName: 'Security Blanket',
      instruments: ['guitar'],
    });
  });

  it('hyphenOrder: song-artist なら 曲名 - アーティスト', () => {
    expect(
      parseTitle('【TAB譜】『夏霞 - あたらよ』【Guitar】【ダウンロード可】', {
        hyphenOrder: 'song-artist',
      }),
    ).toEqual({ songTitle: '夏霞', artistName: 'あたらよ', instruments: ['guitar'] });
  });

  it('既存のアーティストは hyphenOrder より優先', () => {
    expect(
      parseTitle('【TAB】Muse - Hysteria', {
        hyphenOrder: 'song-artist',
        isKnownArtist: (name) => name === 'Muse',
      }),
    ).toMatchObject({ songTitle: 'Hysteria', artistName: 'Muse' });
  });
});

describe('parseTitle：取り込むチャンネルの形', () => {
  it.each([
    // akatsuki TABst.：曲名【TAB】アーティスト
    ['more than words【TAB】羊文学 guitar cover', 'more than words', '羊文学'],
    ['惑星メランコリー【TAB】THE BACK HORN ギターコピー', '惑星メランコリー', 'THE BACK HORN'],
    // federico20：アーティスト /「曲名」
    [
      'Age Factory /「Sleep under star」【弾いてみた】【tab譜】【歌詞】#shorts',
      'Sleep under star',
      'Age Factory',
    ],
    [
      '【tab譜】Age Factory 「Sleep under star」【ギター】【弾いてみた】（歌詞付）',
      'Sleep under star',
      'Age Factory',
    ],
    // ぶり大根：【アーティスト】曲名【TAB譜付】。曲名の側に「/」があればそちらを読む
    [
      '【BUMP OF CHICKEN】K（Sphery Rendezvous Ver.）【TAB譜付 / ギター弾いてみた】',
      'K(Sphery Rendezvous Ver.)',
      'BUMP OF CHICKEN',
    ],
    [
      '【学マス】メタモルフォーゼ / 氷渡香名江【TAB/ギター弾いてみた】',
      'メタモルフォーゼ',
      '氷渡香名江',
    ],
    // 萩原健也：アーティスト "曲名" TAB譜
    ['Cedar Walton "Head And Shoulders" TAB譜 | Jazz Guitar', 'Head And Shoulders', 'Cedar Walton'],
  ])('%s', (title, songTitle, artistName) => {
    expect(parseTitle(title)).toMatchObject({ songTitle, artistName });
  });

  it.each([
    [
      '【TAB有・DL可】So Beautiful/Dizzy Sunfistベース弾いてみた 【ダウンロードは概要欄からどうぞ！】',
      'So Beautiful',
      'Dizzy Sunfist',
    ],
    ['【TAB】雨 / ペトロールズ - live ver (Guitar cover)', '雨', 'ペトロールズ'],
    ['【TAB】Climax Night / Yogee New Waves (Guitar solo)', 'Climax Night', 'Yogee New Waves'],
  ])('後ろの飾りを削る：%s', (title, songTitle, artistName) => {
    expect(parseTitle(title)).toMatchObject({ songTitle, artistName });
  });

  it('先頭の【】が楽器や飾りなら、アーティストとみなさない', () => {
    expect(parseTitle('【ギター】マリーゴールド / あいみょん【TAB】')).toMatchObject({
      songTitle: 'マリーゴールド',
      artistName: 'あいみょん',
    });
  });
});

describe('parseTitle：解析できないとき', () => {
  it('区切りがなければ null', () => {
    expect(parseTitle('【TAB】ただのタイトル ギター')).toBeNull();
  });

  it('片方が空なら null', () => {
    expect(parseTitle('【TAB】 / あいみょん【ギター】')).toBeNull();
  });

  it('楽器がなくても曲名とアーティストは返す（登録シートで選ぶ）', () => {
    expect(parseTitle('マリーゴールド / あいみょん')).toEqual({
      songTitle: 'マリーゴールド',
      artistName: 'あいみょん',
      instruments: [],
    });
  });
});

describe('isTabTitle・extractInstruments', () => {
  it.each([
    ['【TAB譜】a/b【ギター】', true],
    ['【ベースTAB】a/b', true],
    ['【tabs】a/b', true],
    ['a/b TAB', true],
    ['Cedar Walton "Head And Shoulders" TAB譜 | Jazz Guitar', true],
    ['HEY SMITH Goodbye (Guitar tab) - naka79', true],
    ['【弾いてみた】a/b', false],
    ['Stab Me In The Back - X JAPAN', false],
    ['TABLATURE の話', false],
  ])('%s → %s', (title, expected) => {
    expect(isTabTitle(title)).toBe(expected);
  });

  it('楽器は表示順で、重複なし', () => {
    expect(extractInstruments('Bass ギター guitar ドラム ピアノ')).toEqual([
      'guitar',
      'bass',
      'drums',
      'keyboard',
    ]);
  });
});

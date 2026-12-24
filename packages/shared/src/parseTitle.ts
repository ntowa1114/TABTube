import type { Instrument } from './instruments';
import { sortInstruments } from './instruments';

/**
 * YouTube の動画タイトルから曲名・アーティスト・楽器を推定する。
 * 旧取り込みスクリプト（3本。旧サイトの停止とともに削除）の規則を1つにまとめ、取り込むチャンネルの形を足したもの。
 *
 * 対応する形式（先頭の【TAB譜】【ベースTAB】などは取り除いてから解析する）
 * - アーティスト「曲名」、アーティスト "曲名"、アーティスト /「曲名」
 * - 曲名 / アーティスト（既定。順番は slashOrder か isKnownArtist で切り替える）
 * - アーティスト - 曲名（前後に空白のあるハイフン。順番は hyphenOrder か isKnownArtist で切り替える）
 * - 【アーティスト】曲名【TAB譜付】（先頭の括弧が TAB や楽器でないとき）
 * - 曲名【TAB】アーティスト（TAB の括弧が間にあるとき）
 * - 全体が『』で囲まれているもの（例：『曲名 - アーティスト』【Guitar】）は、囲みの中を解析する
 *
 * 登録シートの初期値に使うので、楽器が見つからなくても曲名とアーティストが取れれば結果を返す。
 */
export interface ParsedTitle {
  songTitle: string;
  artistName: string;
  instruments: Instrument[];
}

export interface ParseTitleOptions {
  /** 「A / B」の並び。既定は 'song-artist'（曲名 / アーティスト） */
  slashOrder?: 'song-artist' | 'artist-song';
  /** 「A - B」の並び。既定は 'artist-song'（アーティスト - 曲名） */
  hyphenOrder?: 'song-artist' | 'artist-song';
  /**
   * 既存のアーティストか判定する関数。渡すと「A / B」「A - B」で、
   * 片方だけが既存のアーティストならそちらをアーティストとみなす（slashOrder・hyphenOrder より優先）
   */
  isKnownArtist?: (name: string) => boolean;
}

/** 【TAB】【TABS】【TAB譜】【ベースTAB】や、単語としての TAB・TAB譜（"曲名" TAB譜 | Jazz Guitar）を含むタイトルか */
export function isTabTitle(title: string): boolean {
  const t = title.normalize('NFKC');
  return /【[^】]*TAB/i.test(t) || /(?:^|[\s([|/])TABS?(?:譜)?(?=$|[\s)\]|/】])/i.test(t);
}

/** タイトルに含まれる楽器（表示順） */
export function extractInstruments(title: string): Instrument[] {
  const t = title.normalize('NFKC');
  const found: Instrument[] = [];
  if (/ギター|guitar/i.test(t)) found.push('guitar');
  if (/ベース|bass/i.test(t)) found.push('bass');
  if (/ドラム|drum/i.test(t)) found.push('drums');
  if (/キーボード|ピアノ|keyboard|piano/i.test(t)) found.push('keyboard');
  return sortInstruments(found);
}

// アーティスト名・曲名の後ろに付く余計な語（この語から後ろを削る）。
// 「- live ver」、括弧付きの「(Guitar cover)」、空白なしで続く「ベース弾いてみた」も削る
const NOISE_RE =
  /(?:\s+[-‐–—]\s*(?:live|ライブ)\b|\s+[(（[]?(?:ギター|ベース|ドラム|guitar|bass|drums?|cover|カバー|弾いてみた|叩いてみた|練習|tabs?|full|アレンジ|arrange)|(?:ギター|ベース|ドラム)?(?:弾いてみた|叩いてみた)).*/i;
const BRACKET_TAIL_RE = /\s*[【［[].*$/;
const LEADING_TAB_RE = /^[【［[][^】］\]]*TAB[^】］\]]*[】］\]]\s*/i;
const JAPANESE_RE = /[\u3040-\u9fff\uff00-\uffef]/;

function cleanSong(text: string): string {
  return text.replace(BRACKET_TAIL_RE, '').trim().replace(NOISE_RE, '').trim();
}

function cleanArtist(text: string): string {
  let t = cleanSong(text);
  // 日本語の名前の後ろにある英語表記を削る（例：米津玄師 Kenshi Yonezu → 米津玄師）
  if (JAPANESE_RE.test(t)) t = t.replace(/\s+[A-Za-z][A-Za-z\s]*$/, '').trim();
  return t;
}

function decideOrder(
  left: string,
  right: string,
  fallback: 'song-artist' | 'artist-song',
  isKnownArtist?: (name: string) => boolean,
): 'song-artist' | 'artist-song' {
  if (isKnownArtist) {
    const leftKnown = isKnownArtist(cleanArtist(left));
    const rightKnown = isKnownArtist(cleanArtist(right));
    if (leftKnown && !rightKnown) return 'artist-song';
    if (rightKnown && !leftKnown) return 'song-artist';
  }
  return fallback;
}

function build(songRaw: string, artistRaw: string, title: string): ParsedTitle | null {
  const songTitle = cleanSong(songRaw);
  const artistName = cleanArtist(artistRaw);
  if (!songTitle || !artistName) return null;
  return { songTitle, artistName, instruments: extractInstruments(title) };
}

export function parseTitle(title: string, options: ParseTitleOptions = {}): ParsedTitle | null {
  const normalized = title.normalize('NFKC').trim();
  const rest = normalized.replace(LEADING_TAB_RE, '').trim();
  // 『曲名 - アーティスト』【Guitar】 のように全体を『』で囲む形は、囲みの中だけを見る
  const body = rest.match(/^『([^』]+)』/)?.[1]?.trim() ?? rest;

  // 【アーティスト】曲名【TAB譜付 / ギター弾いてみた】。曲名の側に「/」があれば、そちらを解析する
  // 先頭の【ギター】【初心者向け】などの飾りは外してから読む
  const lead = body.match(/^【([^】]+)】\s*([^【]+)/);
  if (lead && isArtistBracket(lead[1]!)) {
    const inner = lead[2]!.trim();
    return inner.includes('/')
      ? parseBody(inner, normalized, options)
      : build(inner, lead[1]!, normalized);
  }
  return parseBody(lead ? body.slice(body.indexOf('】') + 1).trim() : body, normalized, options);
}

/** 先頭の【】がアーティスト名か（TAB・楽器・「弾いてみた」などの飾りでないか） */
function isArtistBracket(text: string): boolean {
  return (
    !/TAB|弾いて|叩いて|cover|カバー|コピー|練習|full|ダウンロード|初心者|歌詞|再アップ|MV|PV|公式|解説|ライブ|live/i.test(
      text,
    ) && extractInstruments(text).length === 0
  );
}

function parseBody(body: string, normalized: string, options: ParseTitleOptions) {
  const slashOrder = options.slashOrder ?? 'song-artist';
  const hyphenOrder = options.hyphenOrder ?? 'artist-song';

  // アーティスト「曲名」・アーティスト "曲名"（スラッシュより前に括弧があるか、「/」のすぐ後に括弧があるとき）
  const quoteIdx = body.search(/[「"“]/);
  const slashIdx = body.search(/\//);
  const quote = body.match(/^(.+?)\s*\/?\s*(?:「(.+?)」|"(.+?)"|“(.+?)”)/);
  if (quote && (slashIdx === -1 || quoteIdx < slashIdx || /^[^/「"“]+\/\s*[「"“]/.test(body))) {
    return build(quote[2] ?? quote[3] ?? quote[4]!, quote[1]!, normalized);
  }

  if (slashIdx !== -1) {
    const left = body.slice(0, slashIdx);
    const right = body.slice(slashIdx + 1);
    return decideOrder(left, right, slashOrder, options.isKnownArtist) === 'song-artist'
      ? build(left, right, normalized)
      : build(right, left, normalized);
  }

  const hyphen = body.match(/^(.+?)\s+[-‐–—]\s+(.+)$/);
  if (hyphen) {
    const [, left, right] = hyphen as unknown as [string, string, string];
    return decideOrder(left, right, hyphenOrder, options.isKnownArtist) === 'artist-song'
      ? build(right, left, normalized)
      : build(left, right, normalized);
  }

  // 曲名【TAB】アーティスト guitar cover
  const mid = body.match(/^([^【]+?)\s*【[^】]*TAB[^】]*】\s*(.+)$/i);
  if (mid) return build(mid[1]!, mid[2]!, normalized);

  return null;
}

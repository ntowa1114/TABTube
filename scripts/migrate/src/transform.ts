import { normalize, sortInstruments, type Instrument } from '@tabtube/shared';
import { suggestArtistFix, type NameFix } from './fixes';
import { deterministicUlid } from './ids';
import { similarPairs } from './similar';

export interface SourceRow {
  id: number;
  youtube_id: string;
  title: string;
  artist_name: string;
  instrument: string;
  /** ISO 8601（UTC） */
  created_at: string;
}

export interface MigratedArtist {
  artistId: string;
  name: string;
  nameNorm: string;
  /** まとめた別の表記（name と正規化後が違うものだけ） */
  aliases: string[];
  createdAt: string;
  videoCount: number;
}

export interface MigratedVideo {
  youtubeId: string;
  songTitle: string;
  artistId: string;
  instruments: Instrument[];
  createdAt: string;
}

export interface TitleConflict {
  youtubeId: string;
  chosenTitle: string;
  chosenArtist: string;
  otherTitles: string;
  otherArtists: string;
}

export interface OtherInstrument {
  youtubeId: string;
  title: string;
  instrument: string;
}

export interface NameFixRow {
  original: string;
  videos: number;
  /** 自動の案 */
  suggestedName: string;
  /** 曲名の後ろに付けるパート（Gt1 など） */
  part: string;
  /** ユーザーが書く：空なら案のとおり。直さないなら元の名前を、別の名前ならその名前を書く */
  fixedName: string;
}

export interface SwapCandidate {
  youtubeId: string;
  songTitle: string;
  artistName: string;
  /** 組み合わせの相手の数（曲名側・アーティスト名側）。多い方がアーティストらしい */
  songAsArtistVideos: number;
  artistVideos: number;
  ytTitle: string;
  /** 案の根拠。channel は決めきれずチャンネルの多数派に合わせたもの（確認してほしい） */
  basis: 'partners' | 'channel';
  /** 自動の案（yes なら入れ替える） */
  suggested: 'yes' | 'no';
  /** ユーザーが書く：空なら案のとおり。yes / no で上書き */
  swap: string;
}

export interface MergeCandidate {
  aNorm: string;
  aName: string;
  aVideos: number;
  bNorm: string;
  bName: string;
  bVideos: number;
  distance: number;
  /** ユーザーが書く：yes ならまとめる。空・それ以外はまとめない */
  merge: string;
}

export interface TransformResult {
  videos: MigratedVideo[];
  artists: MigratedArtist[];
  titleConflicts: TitleConflict[];
  otherInstruments: OtherInstrument[];
  mergeCandidates: MergeCandidate[];
  nameFixes: NameFixRow[];
  swapCandidates: SwapCandidate[];
  stats: {
    sourceRows: number;
    videos: number;
    artists: number;
    mergedByDecision: number;
    namesFixed: number;
    swapped: number;
  };
}

export interface TransformOptions {
  mergeDecisions?: Map<string, boolean>;
  /** 元の名前 → 直した名前（CSV で書き換えたもの）。なければ自動の案 */
  nameFixes?: Map<string, NameFix>;
  /** youtubeId → 入れ替えるか。なければ案のとおり */
  swapDecisions?: Map<string, boolean>;
  /** 入れ替えの候補を出すときの参考（YouTube のタイトル） */
  ytTitles?: Map<string, string>;
  /** 決めきれない入れ替えを、チャンネルごとの多数派で決める */
  ytChannels?: Map<string, string>;
}

const INSTRUMENT_MAP: Record<string, Instrument> = {
  ギター: 'guitar',
  guitar: 'guitar',
  ベース: 'bass',
  bass: 'bass',
};

export function mapInstrument(value: string): Instrument | null {
  return INSTRUMENT_MAP[value.trim().toLowerCase()] ?? INSTRUMENT_MAP[value.trim()] ?? null;
}

const newestFirst = (a: SourceRow, b: SourceRow) =>
  b.created_at.localeCompare(a.created_at) || b.id - a.id;

/** 10-migration-plan.md P4-1 の変換の規則 */
export function transform(rows: SourceRow[], options: TransformOptions = {}): TransformResult {
  const decisions = options.mergeDecisions ?? new Map<string, boolean>();

  // 0. アーティスト名の付け足しを取る（Gt1 などは曲名の後ろへ）
  const nameCounts = new Map<string, Set<string>>();
  for (const r of rows) {
    const set = nameCounts.get(r.artist_name.trim()) ?? new Set();
    set.add(r.youtube_id);
    nameCounts.set(r.artist_name.trim(), set);
  }
  const nameFixes: NameFixRow[] = [];
  const fixOf = new Map<string, NameFix>();
  for (const [original, ids] of nameCounts) {
    const fix = options.nameFixes?.get(original) ?? suggestArtistFix(original);
    fixOf.set(original, fix);
    const suggested = suggestArtistFix(original);
    if (suggested.name !== original || suggested.part || options.nameFixes?.has(original)) {
      const override = options.nameFixes?.get(original);
      nameFixes.push({
        original,
        videos: ids.size,
        suggestedName: suggested.name,
        part: fix.part ?? '',
        fixedName: override ? override.name : '',
      });
    }
  }
  rows = rows.map((r) => {
    const fix = fixOf.get(r.artist_name.trim())!;
    return {
      ...r,
      artist_name: fix.name,
      title: fix.part ? `${r.title.trim()} (${fix.part})` : r.title,
    };
  });

  // 1. youtube_id でまとめる（曲名・アーティストは最も新しい行）
  const groups = new Map<string, SourceRow[]>();
  for (const row of rows) {
    const list = groups.get(row.youtube_id) ?? [];
    list.push(row);
    groups.set(row.youtube_id, list);
  }

  const titleConflicts: TitleConflict[] = [];
  const otherInstruments: OtherInstrument[] = [];
  const draft: {
    youtubeId: string;
    songTitle: string;
    artistName: string;
    instruments: Instrument[];
    createdAt: string;
  }[] = [];

  for (const [youtubeId, list] of groups) {
    const sorted = [...list].sort(newestFirst);
    const newest = sorted[0]!;
    const titles = new Set(sorted.map((r) => r.title.trim()));
    const artists = new Set(sorted.map((r) => r.artist_name.trim()));
    if (titles.size > 1 || artists.size > 1) {
      titleConflicts.push({
        youtubeId,
        chosenTitle: newest.title.trim(),
        chosenArtist: newest.artist_name.trim(),
        otherTitles: [...titles].filter((t) => t !== newest.title.trim()).join(' | '),
        otherArtists: [...artists].filter((a) => a !== newest.artist_name.trim()).join(' | '),
      });
    }
    // 2. 楽器
    const instruments: Instrument[] = [];
    for (const r of sorted) {
      const mapped = mapInstrument(r.instrument);
      if (mapped) instruments.push(mapped);
      else {
        instruments.push('other');
        otherInstruments.push({ youtubeId, title: r.title, instrument: r.instrument });
      }
    }
    draft.push({
      youtubeId,
      songTitle: newest.title.trim(),
      artistName: newest.artist_name.trim(),
      instruments: sortInstruments(instruments),
      // 5. 元の値（まとめた中で最も古い行）
      createdAt: sorted.at(-1)!.created_at,
    });
  }

  // 曲名とアーティスト名が逆の動画。アーティストはいろいろな曲と組み合わせて出てくるが、
  // 曲はたいてい1つの相手としか出てこない。組み合わせの相手の数が多い方をアーティストとみなす。
  // 相手の数が同じで決められないときは、同じチャンネルで多かった向きに合わせる
  const partners = new Map<string, Set<string>>();
  const addPartner = (a: string, b: string) => {
    const set = partners.get(a) ?? new Set<string>();
    set.add(b);
    partners.set(a, set);
  };
  for (const v of draft) {
    const song = normalize(v.songTitle);
    const artist = normalize(v.artistName);
    if (!song || !artist || song === artist) continue;
    addPartner(song, artist);
    addPartner(artist, song);
  }
  const partnerCount = (n: string) => partners.get(n)?.size ?? 0;

  const votes = new Map<string, { swap: number; keep: number }>();
  const verdicts = draft.map((v) => {
    const song = normalize(v.songTitle);
    const artist = normalize(v.artistName);
    const songSide = partnerCount(song);
    const artistSide = partnerCount(artist);
    const verdict: 'swap' | 'keep' | 'tie' =
      !song || song === artist
        ? 'keep'
        : songSide > artistSide
          ? 'swap'
          : songSide < artistSide
            ? 'keep'
            : 'tie';
    const channel = options.ytChannels?.get(v.youtubeId) ?? '';
    const vote = votes.get(channel) ?? { swap: 0, keep: 0 };
    if (verdict === 'swap') vote.swap++;
    if (verdict === 'keep') vote.keep++;
    votes.set(channel, vote);
    return { v, verdict, channel, songSide, artistSide };
  });

  const swapCandidates: SwapCandidate[] = [];
  let swapped = 0;
  for (const { v, verdict, channel, songSide, artistSide } of verdicts) {
    const vote = votes.get(channel)!;
    const channelSwaps = channel !== '' && vote.swap > vote.keep;
    const suggested = verdict === 'swap' || (verdict === 'tie' && channelSwaps);
    // 候補として出すのは、入れ替える案のものと、決めきれなかったもの
    if (!suggested && verdict !== 'tie') continue;
    if (!suggested && !channelSwaps && vote.swap === 0) continue;
    const decided = options.swapDecisions?.get(v.youtubeId);
    const doSwap = decided ?? suggested;
    swapCandidates.push({
      youtubeId: v.youtubeId,
      songTitle: v.songTitle,
      artistName: v.artistName,
      songAsArtistVideos: songSide,
      artistVideos: artistSide,
      ytTitle: options.ytTitles?.get(v.youtubeId) ?? '',
      basis: verdict === 'tie' ? 'channel' : 'partners',
      suggested: suggested ? 'yes' : 'no',
      swap: decided === undefined ? '' : decided ? 'yes' : 'no',
    });
    if (doSwap) {
      [v.songTitle, v.artistName] = [v.artistName, v.songTitle];
      swapped++;
    }
  }
  // 確認してほしいもの（チャンネルの多数派で決めたもの）を先に
  swapCandidates.sort(
    (a, b) =>
      (a.basis === 'channel' ? 0 : 1) - (b.basis === 'channel' ? 0 : 1) ||
      a.ytTitle.localeCompare(b.ytTitle),
  );

  // 3. アーティスト：正規化した名前が同じものを1人にまとめる
  interface Cluster {
    norm: string;
    spellings: Map<string, { count: number; newest: string }>;
    videos: number;
    firstAt: string;
  }
  const clusters = new Map<string, Cluster>();
  for (const v of draft) {
    const norm = normalize(v.artistName) || v.artistName;
    const c = clusters.get(norm) ?? { norm, spellings: new Map(), videos: 0, firstAt: v.createdAt };
    const s = c.spellings.get(v.artistName) ?? { count: 0, newest: '' };
    s.count++;
    if (v.createdAt > s.newest) s.newest = v.createdAt;
    c.spellings.set(v.artistName, s);
    c.videos++;
    if (v.createdAt < c.firstAt) c.firstAt = v.createdAt;
    clusters.set(norm, c);
  }
  // 表記は、使われている数が多いもの → 新しいもの
  const displayName = (c: Cluster) =>
    [...c.spellings.entries()].sort(
      (a, b) => b[1].count - a[1].count || b[1].newest.localeCompare(a[1].newest),
    )[0]![0];

  // 似ている名前の候補（ユーザーの判断を引き継ぐ）
  const pairKey = (a: string, b: string) => (a < b ? `${a}\t${b}` : `${b}\t${a}`);
  const mergeCandidates: MergeCandidate[] = similarPairs([...clusters.keys()]).map((p) => {
    const a = clusters.get(p.a)!;
    const b = clusters.get(p.b)!;
    const decided = decisions.get(pairKey(p.a, p.b));
    return {
      aNorm: p.a,
      aName: displayName(a),
      aVideos: a.videos,
      bNorm: p.b,
      bName: displayName(b),
      bVideos: b.videos,
      distance: p.distance,
      merge: decided === undefined ? '' : decided ? 'yes' : 'no',
    };
  });

  // 「まとめる」とされた組を union-find でつなぐ。代表は動画の多い方（同じなら名前順）
  const parent = new Map<string, string>([...clusters.keys()].map((k) => [k, k]));
  const find = (k: string): string => {
    let r = k;
    while (parent.get(r) !== r) r = parent.get(r)!;
    parent.set(k, r);
    return r;
  };
  let mergedByDecision = 0;
  for (const c of mergeCandidates) {
    if (c.merge !== 'yes') continue;
    const ra = find(c.aNorm);
    const rb = find(c.bNorm);
    if (ra === rb) continue;
    const [keep, drop] =
      clusters.get(ra)!.videos > clusters.get(rb)!.videos ||
      (clusters.get(ra)!.videos === clusters.get(rb)!.videos && ra < rb)
        ? [ra, rb]
        : [rb, ra];
    parent.set(drop, keep);
    mergedByDecision++;
  }

  const groupsByRoot = new Map<string, Cluster[]>();
  for (const c of clusters.values()) {
    const root = find(c.norm);
    groupsByRoot.set(root, [...(groupsByRoot.get(root) ?? []), c]);
  }
  const artistIdByNorm = new Map<string, string>();
  const artists: MigratedArtist[] = [];
  for (const [root, members] of groupsByRoot) {
    const main = clusters.get(root)!;
    const name = displayName(main);
    const nameNorm = normalize(name) || name;
    const firstAt = members.map((m) => m.firstAt).sort()[0]!;
    // ID は代表の正規化した名前から決める（何度実行しても同じ）
    const artistId = deterministicUlid(`artist:${root}`, Date.parse(firstAt));
    // 別名：代表と正規化後が違う表記（まとめた他の人の表記）
    const aliases = members
      .filter((m) => m.norm !== root)
      .map(displayName)
      .sort();
    artists.push({
      artistId,
      name,
      nameNorm,
      aliases,
      createdAt: firstAt,
      videoCount: members.reduce((n, m) => n + m.videos, 0),
    });
    for (const m of members) artistIdByNorm.set(m.norm, artistId);
  }

  const videos: MigratedVideo[] = draft
    .map((v) => ({
      youtubeId: v.youtubeId,
      songTitle: v.songTitle,
      artistId: artistIdByNorm.get(normalize(v.artistName) || v.artistName)!,
      instruments: v.instruments,
      createdAt: v.createdAt,
    }))
    .sort(
      (a, b) => a.createdAt.localeCompare(b.createdAt) || a.youtubeId.localeCompare(b.youtubeId),
    );

  return {
    videos,
    artists: artists.sort((a, b) => a.nameNorm.localeCompare(b.nameNorm)),
    titleConflicts,
    otherInstruments,
    mergeCandidates,
    nameFixes: nameFixes.sort(
      (a, b) => b.videos - a.videos || a.original.localeCompare(b.original),
    ),
    swapCandidates,
    stats: {
      sourceRows: rows.length,
      videos: videos.length,
      artists: artists.length,
      mergedByDecision,
      namesFixed: [...fixOf].filter(([original, f]) => f.name !== original || f.part).length,
      swapped,
    },
  };
}

export const mergeDecisionKey = (a: string, b: string) => (a < b ? `${a}\t${b}` : `${b}\t${a}`);

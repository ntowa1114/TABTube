import {
  normalize,
  tokenize,
  toInstrument,
  type Catalog,
  type Instrument,
  type VideoSummary,
} from '@tabtube/shared';
import { isOtherInstrument, matchesInstrument, type InstrumentFilterValue } from './instruments';

export const SORTS = ['new', 'old', 'title', 'artist', 'popular'] as const;
export type Sort = (typeof SORTS)[number];
/** match は検索語があるときだけの既定の並び（前方一致が先） */
export type SortOrMatch = Sort | 'match';

export interface LibraryArtist {
  id: string;
  name: string;
  kana?: string;
  videoCount: number;
  /** 名前・読み・別名を1つずつ正規化したもの */
  norms: string[];
}

export interface LibraryVideo extends VideoSummary {
  titleNorm: string;
  /** 検索の対象（曲名・アーティスト名・読み・別名） */
  norm: string;
}

export interface Library {
  /** 新しい順 */
  videos: LibraryVideo[];
  videoById: Map<string, LibraryVideo>;
  artistById: Map<string, LibraryArtist>;
}

/** カタログ（通信量を減らすため短いキー）を、画面で使う形にする */
export function buildLibrary(catalog: Catalog): Library {
  const artistById = new Map<string, LibraryArtist>(
    catalog.artists.map((a) => [
      a.id,
      { id: a.id, name: a.name, kana: a.kana, videoCount: 0, norms: a.norm.split(' ') },
    ]),
  );
  const videos: LibraryVideo[] = [];
  for (const v of catalog.videos) {
    const artist = artistById.get(v.a);
    if (!artist) continue;
    artist.videoCount += 1;
    videos.push({
      youtubeId: v.id,
      songTitle: v.t,
      artist: { id: artist.id, name: artist.name },
      instruments: v.i,
      favoriteCount: v.f,
      durationSec: v.d,
      status: 'active',
      createdAt: v.c,
      titleNorm: normalize(v.t),
      norm: v.n,
    });
  }
  return index(videos, artistById);
}

const index = (videos: LibraryVideo[], artistById: Map<string, LibraryArtist>): Library => ({
  videos: videos.sort(byNew),
  videoById: new Map(videos.map((v) => [v.youtubeId, v])),
  artistById,
});

const countVideos = (
  artistById: Map<string, LibraryArtist>,
  id: string | undefined,
  by: number,
) => {
  const artist = id === undefined ? undefined : artistById.get(id);
  if (artist) artistById.set(artist.id, { ...artist, videoCount: artist.videoCount + by });
};

/** 動画を1本取り除いたライブラリを作る */
export function withoutVideo(library: Library, youtubeId: string): Library {
  const old = library.videoById.get(youtubeId);
  if (!old) return library;
  const artistById = new Map(library.artistById);
  countVideos(artistById, old.artist.id, -1);
  return index(
    library.videos.filter((v) => v !== old),
    artistById,
  );
}

/** 登録・編集した動画を、カタログの更新を待たずに入れたライブラリを作る */
export function withVideo(
  library: Library,
  video: Omit<VideoSummary, 'favoriteCount' | 'durationSec'> & { durationSec: number | null },
  newArtist: { kana?: string; aliases?: string[] } = {},
): Library {
  const { youtubeId, songTitle, artist, instruments, durationSec, status, createdAt } = video;
  const rest = withoutVideo(library, youtubeId);
  if (status !== 'active') return rest;
  const artistById = new Map(rest.artistById);
  if (!artistById.has(artist.id)) {
    const { kana, aliases = [] } = newArtist;
    const norms = [artist.name, kana ?? '', ...aliases].map(normalize).filter(Boolean);
    artistById.set(artist.id, { ...artist, kana, videoCount: 0, norms });
  }
  countVideos(artistById, artist.id, 1);
  const titleNorm = normalize(songTitle);
  const added: LibraryVideo = {
    youtubeId,
    songTitle,
    artist,
    instruments,
    favoriteCount: library.videoById.get(youtubeId)?.favoriteCount ?? 0,
    durationSec: durationSec ?? undefined,
    status,
    createdAt,
    titleNorm,
    norm: [titleNorm, ...artistById.get(artist.id)!.norms].join(' '),
  };
  return index([...rest.videos, added], artistById);
}

const collator = new Intl.Collator('ja', { numeric: true, sensitivity: 'base' });
const byNew = (a: VideoSummary, b: VideoSummary) =>
  a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0;

function comparator(library: Library, sort: Sort): (a: LibraryVideo, b: LibraryVideo) => number {
  const artist = (v: LibraryVideo) => library.artistById.get(v.artist.id);
  switch (sort) {
    case 'new':
      return byNew;
    case 'old':
      return (a, b) => byNew(b, a);
    case 'title':
      return (a, b) => collator.compare(a.songTitle, b.songTitle) || byNew(a, b);
    case 'artist': {
      const key = (v: LibraryVideo) => artist(v)?.kana || v.artist.name;
      return (a, b) =>
        collator.compare(key(a), key(b)) || collator.compare(a.songTitle, b.songTitle);
    }
    case 'popular':
      // お気に入りが少ないうちは差がつかないので、動画の多いアーティストを先にする
      return (a, b) =>
        b.favoriteCount - a.favoriteCount ||
        (artist(b)?.videoCount ?? 0) - (artist(a)?.videoCount ?? 0) ||
        byNew(a, b);
  }
}

/** 曲名の前方一致 → アーティストの前方一致 → 部分一致（11 §4） */
function matchRank(library: Library, video: LibraryVideo, whole: string, tokens: string[]): number {
  const names = library.artistById.get(video.artist.id)?.norms ?? [];
  const artistStarts = (text: string) => names.some((name) => name.startsWith(text));
  if (video.titleNorm === whole) return 0;
  if (video.titleNorm.startsWith(whole)) return 1;
  if (artistStarts(whole)) return 2;
  if (tokens.some((t) => video.titleNorm.startsWith(t))) return 3;
  if (tokens.some(artistStarts)) return 4;
  return 5;
}

export interface SearchOptions {
  q?: string;
  filter?: InstrumentFilterValue;
  sort?: SortOrMatch;
  artistId?: string;
}

export function searchVideos(library: Library, options: SearchOptions): LibraryVideo[] {
  const { q = '', filter = 'all', sort = 'match', artistId } = options;
  const tokens = tokenize(q);
  if (q.trim() !== '' && tokens.length === 0) return []; // 記号だけ
  // 「ギター」「bass」などの単語は、曲名に含まれるものに加えて、その楽器の動画にも当てる
  const words = tokens.map((text) => ({ text, instrument: toInstrument(text) }));

  const found = library.videos.filter(
    (v) =>
      (!artistId || v.artist.id === artistId) &&
      matchesInstrument(filter, v.instruments) &&
      words.every(
        (w) =>
          v.norm.includes(w.text) ||
          (w.instrument !== null && v.instruments.includes(w.instrument)),
      ),
  );
  if (sort === 'match') {
    if (tokens.length === 0) return found;
    const whole = tokens.join('');
    const popular = comparator(library, 'popular');
    return found
      .map((video) => ({ video, rank: matchRank(library, video, whole, tokens) }))
      .sort((a, b) => a.rank - b.rank || popular(a.video, b.video))
      .map(({ video }) => video);
  }
  return sort === 'new' ? found : found.sort(comparator(library, sort));
}

/** 検索語がアーティスト名の頭に一致したら返す。完全一致と、動画の多い人を優先する */
export function findArtist(library: Library, q: string): LibraryArtist | null {
  const whole = normalize(q);
  if (whole === '') return null;
  let best: { artist: LibraryArtist; exact: boolean } | null = null;
  for (const artist of library.artistById.values()) {
    if (artist.videoCount === 0 || !artist.norms.some((n) => n.startsWith(whole))) continue;
    const exact = artist.norms.includes(whole);
    if (
      !best ||
      (exact && !best.exact) ||
      (exact === best.exact && artist.videoCount > best.artist.videoCount)
    ) {
      best = { artist, exact };
    }
  }
  return best?.artist ?? null;
}

/** 入力の途中の候補。前方一致と、動画の多い人を先に出す */
export function suggestArtists(library: Library, text: string, limit: number): LibraryArtist[] {
  const whole = normalize(text);
  if (whole === '') return [];
  const starts = (a: LibraryArtist) => a.norms.some((n) => n.startsWith(whole));
  return [...library.artistById.values()]
    .filter((a) => a.norms.some((n) => n.includes(whole)))
    .sort((a, b) => Number(starts(b)) - Number(starts(a)) || b.videoCount - a.videoCount)
    .slice(0, limit);
}

/** 名前・読み・別名のどれかが同じアーティスト */
export function exactArtist(library: Library, text: string): LibraryArtist | null {
  const whole = normalize(text);
  if (whole === '') return null;
  return [...library.artistById.values()].find((a) => a.norms.includes(whole)) ?? null;
}

export function popularArtists(library: Library, limit: number): LibraryArtist[] {
  return [...library.artistById.values()]
    .filter((a) => a.videoCount > 0)
    .sort((a, b) => b.videoCount - a.videoCount || collator.compare(a.name, b.name))
    .slice(0, limit);
}

/** トップとホームの「人気」「新着」。まとめて登録された日でも偏らないよう、1アーティスト1本にする */
export function pickHighlights(
  library: Library,
  filter: InstrumentFilterValue,
  counts: { popular: number; latest: number },
): { popular: LibraryVideo[]; latest: LibraryVideo[] } {
  const pick = (videos: LibraryVideo[], limit: number, skip: ReadonlySet<string>) => {
    const artists = new Set<string>();
    const picked: LibraryVideo[] = [];
    for (const v of videos) {
      if (picked.length >= limit) break;
      if (skip.has(v.youtubeId) || artists.has(v.artist.id)) continue;
      artists.add(v.artist.id);
      picked.push(v);
    }
    return picked;
  };
  const popular = pick(
    searchVideos(library, { filter, sort: 'popular' }),
    counts.popular,
    new Set(),
  );
  const shown = new Set(popular.map((v) => v.youtubeId));
  return {
    popular,
    latest: pick(searchVideos(library, { filter, sort: 'new' }), counts.latest, shown),
  };
}

/** 絞り込み中の楽器で開く。「その他の楽器」なら、その動画にある楽器を選ぶ */
export function instrumentToOpen(
  filter: InstrumentFilterValue,
  video: VideoSummary,
): Instrument | undefined {
  if (filter === 'all') return undefined;
  if (filter === 'others') return video.instruments.find(isOtherInstrument);
  return filter;
}

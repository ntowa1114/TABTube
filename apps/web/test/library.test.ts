import { normalize, type Catalog, type Instrument } from '@tabtube/shared';
import { describe, expect, it } from 'vitest';
import {
  buildLibrary,
  exactArtist,
  findArtist,
  instrumentToOpen,
  pickHighlights,
  popularArtists,
  searchVideos,
  suggestArtists,
  withoutVideo,
  withVideo,
  type SearchOptions,
} from '@/lib/library';

const artists = [
  { id: 'w', name: 'WANIMA', norm: 'wanima わにま' },
  { id: 's', name: 'SHANK', norm: 'shank' },
  { id: 't', name: '10-FEET', norm: '10feet てんふぃーと' },
  { id: 'z', name: 'SHANKS', norm: 'shanks' }, // 動画なし
];
const video = (id: string, t: string, a: string, i: Instrument[], day: number, f = 0) => ({
  id,
  t,
  a,
  i,
  f,
  c: `2026-06-${String(day).padStart(2, '0')}T00:00:00Z`,
  n: `${normalize(t)} ${artists.find((x) => x.id === a)!.norm}`,
});
const library = buildLibrary({
  v: 1,
  generatedAt: '2026-06-30T00:00:00Z',
  artists,
  videos: [
    video('v1', 'ともに', 'w', ['guitar', 'bass'], 1),
    video('v2', 'THANX', 'w', ['bass'], 2),
    video('v3', 'Wake Up', 's', ['guitar'], 9),
    video('v4', 'RIVER', 't', ['drums'], 8, 5),
    video('v5', 'ギターの歌', 't', ['keyboard'], 3),
    video('v6', 'Shank You', 'w', ['guitar'], 4),
  ],
} satisfies Catalog);
const ids = (options: SearchOptions) => searchVideos(library, options).map((v) => v.youtubeId);

describe('searchVideos', () => {
  it('読み・全角・記号の違いを越えて見つける', () => {
    expect(ids({ q: 'わにま ともに' })).toEqual(['v1']);
    expect(ids({ q: 'ＷＡＮＩＭＡ　トモニ' })).toEqual(['v1']);
    expect(ids({ q: '10 feet river' })).toEqual(['v4']);
    expect(ids({ q: '見つからない' })).toEqual([]);
    expect(ids({ q: '!!' })).toEqual([]);
  });

  it('曲名の前方一致 → アーティストの前方一致の順に並べる', () => {
    expect(ids({ q: 'shank' })).toEqual(['v6', 'v3']);
  });

  it('楽器の単語は、その楽器の動画にも曲名にも当てる', () => {
    expect(ids({ q: 'ギター', sort: 'new' })).toEqual(['v3', 'v6', 'v5', 'v1']);
    expect(ids({ q: 'wanima bass', sort: 'new' })).toEqual(['v2', 'v1']);
  });

  it('絞り込みと並び順', () => {
    expect(ids({ filter: 'others', sort: 'old' })).toEqual(['v5', 'v4']);
    expect(ids({ sort: 'popular' })[0]).toBe('v4');
    expect(ids({ sort: 'popular' }).slice(1, 4)).toEqual(['v6', 'v2', 'v1']); // 動画の多い WANIMA
    expect(ids({ artistId: 's' })).toEqual(['v3']);
    // 並べ替えても、元の一覧（新しい順）は変わらない
    expect(library.videos.map((v) => v.youtubeId)).toEqual(['v3', 'v4', 'v6', 'v5', 'v2', 'v1']);
  });
});

describe('アーティスト', () => {
  it('完全一致を優先し、動画のない人は出さない', () => {
    expect(findArtist(library, 'ワニマ')?.id).toBe('w');
    expect(findArtist(library, 'shank')?.id).toBe('s');
    expect(findArtist(library, 'shanks')).toBeNull();
    expect(findArtist(library, 'ともに')).toBeNull();
    expect(popularArtists(library, 2).map((a) => a.id)).toEqual(['w', 't']);
  });
});

describe('pickHighlights', () => {
  it('1アーティスト1本にし、新着には人気と同じ動画を出さない', () => {
    const { popular, latest } = pickHighlights(library, 'all', { popular: 2, latest: 3 });
    expect(popular.map((v) => v.youtubeId)).toEqual(['v4', 'v6']);
    expect(latest.map((v) => v.youtubeId)).toEqual(['v3', 'v5', 'v2']);
  });

  it('絞り込み中の楽器で開く', () => {
    const v4 = library.videoById.get('v4')!;
    expect(instrumentToOpen('all', v4)).toBeUndefined();
    expect(instrumentToOpen('others', v4)).toBe('drums');
    expect(instrumentToOpen('bass', v4)).toBe('bass');
  });
});

describe('登録・編集の反映', () => {
  const dto = {
    youtubeId: 'v9',
    songTitle: '新曲',
    artist: { id: 'n', name: 'ニュー' },
    instruments: ['bass' as const],
    status: 'active' as const,
    durationSec: 200,
    createdAt: '2026-07-01T00:00:00Z',
  };
  it('新しい動画とアーティストを、読みでも探せる', () => {
    const next = withVideo(library, dto, { kana: 'しんじん' });
    expect(next.videos[0]?.youtubeId).toBe('v9');
    expect(searchVideos(next, { q: 'シンジン' }).map((v) => v.youtubeId)).toEqual(['v9']);
    expect(next.artistById.get('n')?.videoCount).toBe(1);
    expect(library.videoById.has('v9')).toBe(false);
  });
  it('編集ではアーティストの本数とお気に入り数を保ち、非表示なら外す', () => {
    const edited = { ...dto, youtubeId: 'v4', artist: { id: 'w', name: 'WANIMA' } };
    const next = withVideo(library, edited);
    expect(next.videoById.get('v4')?.favoriteCount).toBe(5);
    expect(next.artistById.get('w')?.videoCount).toBe(4);
    expect(next.artistById.get('t')?.videoCount).toBe(1);
    expect(withVideo(library, { ...edited, status: 'hidden' }).videoById.has('v4')).toBe(false);
    expect(withoutVideo(library, 'ない')).toBe(library);
  });
  it('アーティストの候補と、同じ名前の判定', () => {
    expect(suggestArtists(library, 'ふぃーと', 8).map((a) => a.id)).toEqual(['t']);
    expect(suggestArtists(library, 'shank', 8).map((a) => a.id)).toEqual(['s', 'z']);
    expect(exactArtist(library, 'ワニマ')?.id).toBe('w');
    expect(exactArtist(library, 'wani')).toBeNull();
  });
});

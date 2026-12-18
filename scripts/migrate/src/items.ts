import { normalize } from '@tabtube/shared';
import type { YouTubeInfo } from './enrich';
import type { MigratedArtist, MigratedVideo } from './transform';

/** DynamoDB の項目に変換する（11-backend-spec §3） */
export function videoItem(v: MigratedVideo, yt: YouTubeInfo | undefined, fetchedAt: string) {
  return {
    PK: `VIDEO#${v.youtubeId}`,
    SK: 'META',
    youtubeId: v.youtubeId,
    songTitle: v.songTitle,
    songTitleNorm: normalize(v.songTitle),
    artistId: v.artistId,
    instruments: v.instruments,
    status: yt && yt.unavailable === null ? 'active' : 'unavailable',
    ytTitle: yt?.ytTitle ?? '',
    ytChannel: yt?.ytChannel ?? '',
    ...(yt?.ytDurationSec !== undefined ? { ytDurationSec: yt.ytDurationSec } : {}),
    ytFetchedAt: fetchedAt,
    // 移行した動画は「登録した動画」の一覧（GSI1）に載せない
    createdBy: 'migration',
    createdAt: v.createdAt,
    updatedAt: v.createdAt,
  };
}

export function artistItem(a: MigratedArtist) {
  return {
    PK: `ARTIST#${a.artistId}`,
    SK: 'META',
    artistId: a.artistId,
    name: a.name,
    ...(a.aliases.length ? { aliases: a.aliases } : {}),
    nameNorm: a.nameNorm,
    createdAt: a.createdAt,
  };
}

/** 名前と別名の索引（正規化して同じものは1件） */
export function artistNameItems(a: MigratedArtist) {
  const norms = [...new Set([a.name, ...a.aliases].map(normalize))].filter(Boolean);
  return norms.map((norm) => ({ PK: `ARTISTNAME#${norm}`, SK: 'META', artistId: a.artistId }));
}

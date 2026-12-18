/** 11-backend-spec.md §3 のキー。文字列の組み立てはここだけで行う */
export const keys = {
  video: (youtubeId: string) => ({ PK: `VIDEO#${youtubeId}`, SK: 'META' }),
  videoStats: (youtubeId: string) => ({ PK: `VIDEO#${youtubeId}`, SK: 'STATS' }),
  artist: (artistId: string) => ({ PK: `ARTIST#${artistId}`, SK: 'META' }),
  artistName: (norm: string) => ({ PK: `ARTISTNAME#${norm}`, SK: 'META' }),
  creatorGsi: (sub: string, createdAt: string) => ({
    GSI1PK: `CREATOR#${sub}`,
    GSI1SK: createdAt,
  }),
};

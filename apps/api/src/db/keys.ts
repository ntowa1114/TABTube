/** 11-backend-spec.md §3 のキー。文字列の組み立てはここだけで行う */
export const keys = {
  video: (youtubeId: string) => ({ PK: `VIDEO#${youtubeId}`, SK: 'META' }),
  videoStats: (youtubeId: string) => ({ PK: `VIDEO#${youtubeId}`, SK: 'STATS' }),
  artist: (artistId: string) => ({ PK: `ARTIST#${artistId}`, SK: 'META' }),
  artistName: (norm: string) => ({ PK: `ARTISTNAME#${norm}`, SK: 'META' }),
  user: (sub: string) => `USER#${sub}`,
  favorite: (sub: string, youtubeId: string) => ({ PK: `USER#${sub}`, SK: `FAV#${youtubeId}` }),
  settings: (sub: string) => ({ PK: `USER#${sub}`, SK: 'SETTINGS' }),
  history: (sub: string, youtubeId: string) => ({ PK: `USER#${sub}`, SK: `HIST#${youtubeId}` }),
  loop: (sub: string, youtubeId: string, loopId: string) => ({
    PK: `USER#${sub}`,
    SK: `LOOP#${youtubeId}#${loopId}`,
  }),
  playlistEntry: (sub: string, playlistId: string) => ({
    PK: `USER#${sub}`,
    SK: `PL#${playlistId}`,
  }),
  playlist: (playlistId: string) => ({ PK: `PL#${playlistId}`, SK: 'META' }),
  playlistItem: (playlistId: string, itemId: string) => ({
    PK: `PL#${playlistId}`,
    SK: `ITEM#${itemId}`,
  }),
  youtubeSearch: (norm: string, tab: '0' | '1') => ({ PK: `YTQ#${norm}#${tab}`, SK: 'RESULT' }),
  searchQuota: (sub: string, date: string) => ({ PK: `USER#${sub}`, SK: `QUOTA#${date}` }),
  report: (youtubeId: string, sub: string) => ({ PK: `REPORT#${youtubeId}`, SK: `BY#${sub}` }),
  reportSummary: (youtubeId: string) => ({ PK: `REPORT#${youtubeId}`, SK: 'SUMMARY' }),
  openReportsGsi: 'REPORTS#open',
  /** 取り込むチャンネル（GSI1 の CHANNELS で一覧にする） */
  channel: (channelId: string) => ({ PK: `CHANNEL#${channelId}`, SK: 'META' }),
  channelsGsi: 'CHANNELS',
  /** 取り込み待ちの動画。チャンネルごとのパーティションで、SK は公開日時の順 */
  ingestQueuePk: (channelId: string) => `INGESTQ#${channelId}`,
  ingestQueue: (channelId: string, publishedAt: string, youtubeId: string) => ({
    PK: `INGESTQ#${channelId}`,
    SK: `${publishedAt}#${youtubeId}`,
  }),
  /** 自動では登録できず、管理者に確かめてもらう動画 */
  ingestReviewPk: 'INGEST#REVIEW',
  ingestReview: (youtubeId: string) => ({ PK: 'INGEST#REVIEW', SK: `VIDEO#${youtubeId}` }),
  /** 取り込みの状態（前回最後に登録したチャンネルとアーティスト） */
  ingestState: { PK: 'INGEST#STATE', SK: 'META' },
  creatorGsi: (sub: string, createdAt: string) => ({
    GSI1PK: `CREATOR#${sub}`,
    GSI1SK: createdAt,
  }),
};

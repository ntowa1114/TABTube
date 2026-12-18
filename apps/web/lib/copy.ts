import type { PendingActionType } from './auth/pending-action';

/** 画面に出す文言（decide_docs/07-states-and-copy.md）。画面には直接書かず、ここに集める */
export const copy = {
  appName: 'TABTube',
  nav: {
    home: 'ホーム',
    search: '検索',
    player: 'プレイヤー',
    me: 'マイページ',
    login: 'ログイン',
    label: 'メインメニュー',
    skip: '本文へ移動',
  },
  titles: {
    artist: 'アーティスト',
    playlist: 'プレイリスト',
    settings: '設定',
    terms: '利用規約',
    privacy: 'プライバシーポリシー',
    notFound: 'ページが見つかりません',
  },
  header: { search: '曲・アーティストを探す' },
  legal: {
    terms: '利用規約',
    privacy: 'プライバシーポリシー',
    youtubeTerms: 'YouTube利用規約',
    googlePrivacy: 'Googleプライバシーポリシー',
    youtubeApi: 'YouTube API Servicesを利用しています',
    label: '規約とポリシー',
  },
  top: {
    heading: ['弾きたい曲を、', '今日弾けるように。'],
    start: '無料ではじめる',
    note: 'ログインなしで検索・練習できます',
    loginNote: 'ログインすると、区間・お気に入り・プレイリストを保存できます',
  },
  login: {
    defaultTitle: 'ログインすると保存できます',
    body: '区間・お気に入り・プレイリストを保存して、別の端末でも使えます',
    google: 'Googleでログイン',
    later: 'あとで',
    failed: 'ログインできませんでした。もう一度お試しください',
    working: 'ログインしています…',
  },
  relogin: {
    title: '再ログインのお願い',
    body: 'ログインの有効期限が切れました。もう一度ログインしてください。',
    note: '再ログイン後は、元の画面に戻ります。',
    google: 'Googleでログインする',
  },
  guestNotice: 'ログインすると、区間やお気に入りを保存して別の端末でも使えます',
  offline: 'オフラインです',
  settings: {
    theme: 'テーマ',
    themes: { light: 'ライト', dark: 'ダーク', system: '端末に合わせる' },
    motion: '動きを減らす',
    motions: { system: '端末の設定に合わせる', reduce: '常に減らす' },
    logout: 'ログアウト',
  },
  errors: {
    network: '接続できませんでした。通信環境を確認してください',
    server: '問題が発生しました。時間をおいてもう一度お試しください',
    notFound: '見つかりませんでした',
    retry: 'もう一度試す',
    home: 'ホームへ戻る',
  },
  close: '閉じる',
  comingSoon: 'この画面は準備中です',
} as const;

/** M-10 の見出し。押した操作に合わせて変える */
export const loginTitles: Partial<Record<PendingActionType, string>> = {
  toggleFavorite: 'お気に入りに追加するにはログインしてください',
  addToPlaylist: 'プレイリストに追加するにはログインしてください',
  copyPlaylist: 'プレイリストをコピーするにはログインしてください',
  saveLoop: '区間を保存するにはログインしてください',
  youtubeSearch: 'YouTube検索にはログインが必要です',
  registerVideo: '動画を登録するにはログインしてください',
  report: '通報するにはログインしてください',
};
